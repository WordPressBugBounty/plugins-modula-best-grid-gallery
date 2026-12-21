<?php
/**
 * Loads the canonical v2 settings schema document from PHP (types, defaults, items, metadata).
 * The array lives in includes/v2/settings/data/settings-v2-document.php.
 * Optional default tooltips: settings-v2-editor-field-help.php (merged when editorDescription is empty).
 * Slider units: settings-v2-editor-field-units.php (merged when editorControl names no unit).
 *
 * @package Modula
 */

namespace Modula\V2\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Class Settings_Schema_Document
 */
class Settings_Schema_Document {

	/**
	 * Parts of a contribution that register keys, in the order they are read.
	 */
	private const KEY_PARTS = array( 'groups', 'fields', 'values', 'items' );

	/**
	 * Most refusals kept per request, so a misbehaving provider cannot grow memory.
	 */
	private const MAX_REJECTED = 50;

	/**
	 * A presentation stub's keys that a registration replacing it keeps unless it sets
	 * them: the editor's lock and upsell (`over_stub()`).
	 */
	private const STUB_PRESENTATION_KEYS = array( 'editorShowInLite', 'editorOmitControlInLite', 'editorLightboxLiteUpsell' );

	/**
	 * The merged document, cached once contributions could be read.
	 *
	 * @var array<string, mixed>|null
	 */
	private static $document = null;

	/**
	 * Lite's own document, before contributions.
	 *
	 * @var array<string, mixed>|null
	 */
	private static $base = null;

	/**
	 * Whether Lite's own document is being loaded (its data file reads the catalogs).
	 *
	 * @var bool
	 */
	private static $building_base = false;

	/**
	 * Bounded diagnostics of refused contributions: reason, and key / provider when known.
	 *
	 * @var array<int, array<string, string>>
	 */
	private static $rejected = array();

	/**
	 * Full document: $schema, $id, title, description, version, settings, items, flatToGroupedMapping*, etc.,
	 * with what Pro registered through `modula_settings_document_contributions` merged in.
	 *
	 * Before `plugins_loaded` has finished, Pro may not have registered yet: Lite's own document
	 * is returned and nothing merged is cached.
	 *
	 * @return array<string, mixed>
	 */
	public static function get_document() {
		if ( null !== self::$document ) {
			return self::$document;
		}
		$base = self::get_base_document();
		if ( ! self::contributions_readable() ) {
			return $base;
		}
		/**
		 * Filter: Modula Pro registers settings into the document (ADR 0062, part 1). Read once
		 * per request, after `plugins_loaded` has finished; see with_contributions() for the shape.
		 *
		 * @param array<int, array<string, mixed>> $contributions Contributions.
		 */
		self::$document = function_exists( 'apply_filters' )
			? self::with_contributions( $base, apply_filters( 'modula_settings_document_contributions', array() ) )
			: $base;
		return self::$document;
	}

	/**
	 * Whether the document is final for this request (contributions read and cached).
	 * Caches built from the document wait for it.
	 *
	 * @return bool
	 */
	public static function is_final() {
		return null !== self::$document;
	}

	/**
	 * Lite's own document, loaded once.
	 *
	 * @return array<string, mixed>
	 */
	private static function get_base_document() {
		if ( null !== self::$base ) {
			return self::$base;
		}
		$data_file = __DIR__ . '/data/settings-v2-document.php';
		if ( ! is_readable( $data_file ) ) {
			self::$base = array();
			return self::$base;
		}
		self::$building_base = true;
		try {
			/** @var array<string, mixed> $loaded */
			$loaded = require $data_file;
		} finally {
			self::$building_base = false;
		}
		self::$base = is_array( $loaded )
			? self::merge_editor_field_units( self::merge_editor_field_help_strings( $loaded ) )
			: array();
		return self::$base;
	}

	/**
	 * The entries Pro registered for the paid values of a field (label and per-value metadata,
	 * such as a hover preset's catalog row), keyed by value. Empty while Lite's own document is
	 * being built, whose enums read the catalogs that call this, and before contributions can be
	 * read; Settings_Schema_Document::is_final() tells a caller whether it may cache the answer.
	 *
	 * @param string $path `group.key`.
	 * @return array<string, array<string, mixed>>
	 */
	public static function contributed_values( $path ) {
		if ( self::$building_base ) {
			return array();
		}
		$entries = self::get_document()['contributions']['values'][ $path ] ?? array();
		return is_array( $entries ) ? $entries : array();
	}

	/**
	 * Contributions can be read once `plugins_loaded` has finished. Without WordPress
	 * (schema codegen, CLI tests) there is nothing to wait for.
	 *
	 * @return bool
	 */
	private static function contributions_readable() {
		if ( ! function_exists( 'did_action' ) || ! function_exists( 'doing_action' ) ) {
			return true;
		}
		return did_action( 'plugins_loaded' ) > 0 && ! doing_action( 'plugins_loaded' );
	}

	/**
	 * Merge contributions into a document. Each contribution is
	 * `{ provider, contract, groups?, fields?, values?, items?, rules? }`:
	 *
	 * - `groups`: group => key => field definition, for a group in `contributionKeys.groups`;
	 * - `fields`: `group.key` => field definition, for a path in `contributionKeys.fields`;
	 * - `values`: `group.key` => value => `{ label, … }`, for values listed in `contributionKeys.values`;
	 * - `items`: item key => field definition, for a key in `contributionKeys.items`;
	 * - `rules`: list of `{ path, when }` visibility rules for fields this contribution registered.
	 *
	 * A key Lite does not present is refused (`unknown_key`); a key Lite defines itself is refused
	 * (`lite_owned`), except a presentation-only stub, which the registered field replaces; a key
	 * registered earlier is refused (`duplicate`). A refusal drops that entry and is recorded; it
	 * never throws. Accepted entries are also recorded under `contributions`, which the editor export reads.
	 *
	 * @param array<string, mixed> $doc           Document with `contributionKeys`.
	 * @param mixed                $contributions Filter result: a list of contributions.
	 * @return array<string, mixed>
	 */
	public static function with_contributions( array $doc, $contributions ) {
		if ( ! is_array( $contributions ) ) {
			self::reject( array( 'reason' => 'malformed' ) );
			return $doc;
		}
		$keys   = self::contribution_keys( $doc );
		$record = array(
			'groups' => array(),
			'fields' => array(),
			'values' => array(),
			'items'  => array(),
			'rules'  => array(),
		);
		foreach ( $contributions as $contribution ) {
			$provider = is_array( $contribution ) ? ( $contribution['provider'] ?? null ) : null;
			if ( ! is_string( $provider ) || '' === $provider ) {
				self::reject( array( 'reason' => 'malformed' ) );
				continue;
			}
			if ( ! self::contract_accepted( $contribution['contract'] ?? null ) ) {
				self::reject(
					array(
						'reason'   => 'contract',
						'provider' => $provider,
					)
				);
				continue;
			}
			$accepted_paths = array();
			foreach ( self::KEY_PARTS as $part ) {
				if ( ! array_key_exists( $part, $contribution ) ) {
					continue;
				}
				if ( ! is_array( $contribution[ $part ] ) ) {
					self::reject_key( 'malformed', $part, $provider );
					continue;
				}
				$merge          = 'merge_' . $part;
				$accepted_paths = array_merge( $accepted_paths, self::$merge( $doc, $record, $keys, $contribution[ $part ], $provider ) );
			}
			$record['rules'] = array_merge( $record['rules'], self::accepted_rules( $contribution['rules'] ?? array(), $accepted_paths, $provider ) );
		}
		if ( array() !== array_filter( $record ) ) {
			$doc['contributions'] = $record;
		}
		return $doc;
	}

	/**
	 * Refusals recorded in this request.
	 *
	 * @return array<int, array<string, string>>
	 */
	public static function rejected() {
		return self::$rejected;
	}

	/**
	 * The paid values Lite presents by name on one field, for Pro to register
	 * (the gallery types the client layout registries accept from outside).
	 *
	 * @param array<string, mixed> $doc  Document with `contributionKeys`.
	 * @param string               $path Grouped path, `group.key`.
	 * @return array<int, string>
	 */
	public static function presented_values( array $doc, $path ) {
		$values = self::contribution_keys( $doc )['values'][ $path ] ?? array();
		return array_values( array_filter( $values, 'is_string' ) );
	}

	/**
	 * The keys a document presents for contributions, normalized.
	 *
	 * @param array<string, mixed> $doc Document.
	 * @return array{groups: array<int, string>, fields: array<int, string>, values: array<string, array<int, string>>, items: array<int, string>}
	 */
	private static function contribution_keys( array $doc ) {
		$raw    = isset( $doc['contributionKeys'] ) && is_array( $doc['contributionKeys'] ) ? $doc['contributionKeys'] : array();
		$values = array();
		foreach ( (array) ( $raw['values'] ?? array() ) as $path => $entry ) {
			$values[ $path ] = isset( $entry['values'] ) && is_array( $entry['values'] ) ? $entry['values'] : array();
		}
		return array(
			'groups' => array_values( (array) ( $raw['groups'] ?? array() ) ),
			'fields' => array_values( (array) ( $raw['fields'] ?? array() ) ),
			'values' => $values,
			'items'  => array_values( (array) ( $raw['items'] ?? array() ) ),
		);
	}

	/**
	 * A contribution's contract number is an integer Lite still serves. A newer one is
	 * accepted: Pro registers in Lite's shape or not at all.
	 *
	 * @param mixed $contract Contribution's contract number.
	 * @return bool
	 */
	private static function contract_accepted( $contract ) {
		return is_int( $contract ) && $contract >= \Modula\V2\Extension_Contract::MINIMUM_PRO;
	}

	/**
	 * Why a field definition cannot be registered over what the document holds, or null when it can.
	 *
	 * @param mixed      $definition Contributed definition.
	 * @param mixed      $current    The document's definition at that key, if any.
	 * @param bool       $taken      Whether an earlier contribution registered the key.
	 * @return string|null
	 */
	private static function field_refusal( $definition, $current, $taken ) {
		if ( ! is_array( $definition ) || ! isset( $definition['type'] ) || ! is_string( $definition['type'] ) ) {
			return 'malformed';
		}
		if ( $taken ) {
			return 'duplicate';
		}
		if ( is_array( $current ) && empty( $current['editorPresentationOnly'] ) ) {
			return 'lite_owned';
		}
		return null;
	}

	/**
	 * A registered field over the presentation stub it replaces. The stub's lock and
	 * upsell stay Lite's presentation: a registration that does not set them keeps
	 * them, so the editor still locks the field by its extension's state (whether it
	 * is on, whether the plan has it) as it did before the move (paid-code-to-pro 40).
	 *
	 * @param array<string, mixed> $definition Accepted definition.
	 * @param mixed                $stub       The document's definition it replaces, if any.
	 * @return array<string, mixed>
	 */
	private static function over_stub( array $definition, $stub ) {
		if ( ! is_array( $stub ) ) {
			return $definition;
		}
		return $definition + array_intersect_key( $stub, array_flip( self::STUB_PRESENTATION_KEYS ) );
	}

	/**
	 * @param array<string, mixed> $doc      Document (mutated).
	 * @param array<string, array> $record   Accepted entries (mutated).
	 * @param array<string, array> $keys     Presented keys.
	 * @param array<mixed, mixed>  $groups   group => key => definition.
	 * @param string               $provider Provider name.
	 * @return array<int, string> Registered `group.key` paths.
	 */
	private static function merge_groups( array &$doc, array &$record, array $keys, array $groups, $provider ) {
		$paths = array();
		foreach ( $groups as $group => $fields ) {
			if ( ! in_array( $group, $keys['groups'], true ) ) {
				self::reject_key( 'unknown_key', (string) $group, $provider );
				continue;
			}
			if ( ! is_array( $fields ) ) {
				self::reject_key( 'malformed', $group, $provider );
				continue;
			}
			foreach ( $fields as $key => $definition ) {
				$path    = $group . '.' . $key;
				$refusal = is_string( $key ) && '' !== $key
					? self::field_refusal( $definition, $doc['settings'][ $group ][ $key ] ?? null, isset( $record['groups'][ $group ][ $key ] ) )
					: 'malformed';
				if ( null !== $refusal ) {
					self::reject_key( $refusal, $path, $provider );
					continue;
				}
				$definition                         = self::over_stub( $definition, $doc['settings'][ $group ][ $key ] ?? null );
				$doc['settings'][ $group ][ $key ]  = $definition;
				$record['groups'][ $group ][ $key ] = $definition;
				$paths[]                            = $path;
			}
		}
		return $paths;
	}

	/**
	 * @param array<string, mixed> $doc      Document (mutated).
	 * @param array<string, array> $record   Accepted entries (mutated).
	 * @param array<string, array> $keys     Presented keys.
	 * @param array<mixed, mixed>  $fields   `group.key` => definition.
	 * @param string               $provider Provider name.
	 * @return array<int, string> Registered `group.key` paths.
	 */
	private static function merge_fields( array &$doc, array &$record, array $keys, array $fields, $provider ) {
		$paths = array();
		foreach ( $fields as $path => $definition ) {
			$ref = self::split_grouped_path( $path );
			if ( null === $ref || ! in_array( $path, $keys['fields'], true ) ) {
				self::reject_key( 'unknown_key', (string) $path, $provider );
				continue;
			}
			list( $group, $key ) = $ref;
			$refusal             = self::field_refusal( $definition, $doc['settings'][ $group ][ $key ] ?? null, isset( $record['fields'][ $path ] ) );
			if ( null !== $refusal ) {
				self::reject_key( $refusal, $path, $provider );
				continue;
			}
			$definition                        = self::over_stub( $definition, $doc['settings'][ $group ][ $key ] ?? null );
			$doc['settings'][ $group ][ $key ] = $definition;
			$record['fields'][ $path ]         = $definition;
			$paths[]                           = $path;
		}
		return $paths;
	}

	/**
	 * Paid values join the field's `enum` and `enumOptionLabels`; the whole entry (label and
	 * per-value metadata) is kept in the record.
	 *
	 * @param array<string, mixed> $doc      Document (mutated).
	 * @param array<string, array> $record   Accepted entries (mutated).
	 * @param array<string, array> $keys     Presented keys.
	 * @param array<mixed, mixed>  $values   `group.key` => value => `{ label, … }`.
	 * @param string               $provider Provider name.
	 * @return array<int, string> No field paths: values register no field.
	 */
	private static function merge_values( array &$doc, array &$record, array $keys, array $values, $provider ) {
		foreach ( $values as $path => $entries ) {
			$ref     = self::split_grouped_path( $path );
			$current = null === $ref ? null : ( $doc['settings'][ $ref[0] ][ $ref[1] ] ?? null );
			if ( ! is_array( $current ) || ! is_array( $entries ) ) {
				self::reject_key( is_array( $current ) ? 'malformed' : 'unknown_key', (string) $path, $provider );
				continue;
			}
			list( $group, $key ) = $ref;
			foreach ( $entries as $value => $entry ) {
				$refusal = self::value_refusal( $keys['values'][ $path ] ?? array(), $current, (string) $value, $entry, isset( $record['values'][ $path ][ $value ] ) );
				if ( null !== $refusal ) {
					self::reject_key( $refusal, $path . '=' . $value, $provider );
					continue;
				}
				$current['enum']                       = array_merge( isset( $current['enum'] ) && is_array( $current['enum'] ) ? $current['enum'] : array(), array( (string) $value ) );
				$current['enumOptionLabels'][ $value ] = $entry['label'];
				$record['values'][ $path ][ $value ]   = $entry;
			}
			$doc['settings'][ $group ][ $key ] = $current;
		}
		return array();
	}

	/**
	 * Why a paid value cannot be registered, or null when it can.
	 *
	 * @param array<int, string>   $presented Values Lite presents on the field.
	 * @param array<string, mixed> $current   The field's definition so far.
	 * @param string               $value     Value name.
	 * @param mixed                $entry     Contributed entry.
	 * @param bool                 $taken     Whether an earlier contribution registered it.
	 * @return string|null
	 */
	private static function value_refusal( array $presented, array $current, $value, $entry, $taken ) {
		if ( ! in_array( $value, $presented, true ) ) {
			return 'unknown_key';
		}
		if ( ! is_array( $entry ) || ! isset( $entry['label'] ) || ! is_string( $entry['label'] ) || '' === $entry['label'] ) {
			return 'malformed';
		}
		if ( $taken ) {
			return 'duplicate';
		}
		if ( in_array( $value, isset( $current['enum'] ) && is_array( $current['enum'] ) ? $current['enum'] : array(), true ) ) {
			return 'lite_owned';
		}
		return null;
	}

	/**
	 * @param array<string, mixed> $doc      Document (mutated).
	 * @param array<string, array> $record   Accepted entries (mutated).
	 * @param array<string, array> $keys     Presented keys.
	 * @param array<mixed, mixed>  $items    Item key => definition.
	 * @param string               $provider Provider name.
	 * @return array<int, string> No settings paths: rules target settings fields.
	 */
	private static function merge_items( array &$doc, array &$record, array $keys, array $items, $provider ) {
		foreach ( $items as $key => $definition ) {
			if ( ! in_array( $key, $keys['items'], true ) ) {
				self::reject_key( 'unknown_key', (string) $key, $provider );
				continue;
			}
			$refusal = self::field_refusal( $definition, $doc['items'][ $key ] ?? null, isset( $record['items'][ $key ] ) );
			if ( null !== $refusal ) {
				self::reject_key( $refusal, $key, $provider );
				continue;
			}
			$doc['items'][ $key ]    = $definition;
			$record['items'][ $key ] = $definition;
		}
		return array();
	}

	/**
	 * Visibility rules for fields the same contribution registered.
	 *
	 * @param mixed              $rules    Contributed rules.
	 * @param array<int, string> $paths    Paths the contribution registered.
	 * @param string             $provider Provider name.
	 * @return array<int, array{path: string, when: array}>
	 */
	private static function accepted_rules( $rules, array $paths, $provider ) {
		if ( ! is_array( $rules ) ) {
			self::reject_key( 'malformed', 'rules', $provider );
			return array();
		}
		$accepted = array();
		foreach ( $rules as $rule ) {
			if ( ! is_array( $rule ) || ! isset( $rule['path'], $rule['when'] ) || ! is_string( $rule['path'] ) || ! is_array( $rule['when'] ) ) {
				self::reject_key( 'malformed', 'rules', $provider );
				continue;
			}
			if ( ! in_array( $rule['path'], $paths, true ) ) {
				self::reject_key( 'unknown_key', $rule['path'], $provider );
				continue;
			}
			$accepted[] = array(
				'path' => $rule['path'],
				'when' => $rule['when'],
			);
		}
		return $accepted;
	}

	/**
	 * @param string $reason   Refusal reason.
	 * @param string $key      Refused key.
	 * @param string $provider Provider name.
	 */
	private static function reject_key( $reason, $key, $provider ) {
		self::reject(
			array(
				'reason'   => $reason,
				'key'      => $key,
				'provider' => $provider,
			)
		);
	}

	/**
	 * @param array<string, string> $diagnostic Reason, and key / provider when known.
	 */
	private static function reject( array $diagnostic ) {
		if ( count( self::$rejected ) < self::MAX_REJECTED ) {
			self::$rejected[] = $diagnostic;
		}
	}

	/**
	 * Split a grouped path (`layout.gutter`) into its group and key.
	 *
	 * @param mixed $path Grouped path.
	 * @return array{0: string, 1: string}|null Group and key, or null when the path is not `group.key`.
	 */
	private static function split_grouped_path( $path ) {
		if ( ! is_string( $path ) ) {
			return null;
		}
		$dot = strpos( $path, '.' );
		if ( false === $dot ) {
			return null;
		}
		$group = substr( $path, 0, $dot );
		$key   = substr( $path, $dot + 1 );
		if ( '' === $group || '' === $key ) {
			return null;
		}
		return array( $group, $key );
	}

	/**
	 * Set `editorControl.unit` from settings-v2-editor-field-units.php when the field names no unit.
	 * Display only: the exporter drops `editorControl` from the REST schema.
	 *
	 * @param array<string, mixed> $doc Full v2 document.
	 * @return array<string, mixed>
	 */
	private static function merge_editor_field_units( array $doc ) {
		$units_file = __DIR__ . '/data/settings-v2-editor-field-units.php';
		if ( ! is_readable( $units_file ) || ! isset( $doc['settings'] ) || ! is_array( $doc['settings'] ) ) {
			return $doc;
		}
		/** @var array<string, string> $units */
		$units = require $units_file;
		if ( ! is_array( $units ) ) {
			return $doc;
		}
		foreach ( $units as $path => $unit ) {
			$ref = self::split_grouped_path( $path );
			if ( null === $ref || ! is_string( $unit ) || '' === $unit ) {
				continue;
			}
			list( $group, $key ) = $ref;
			if ( ! isset( $doc['settings'][ $group ][ $key ] ) || ! is_array( $doc['settings'][ $group ][ $key ] ) ) {
				continue;
			}
			$control = isset( $doc['settings'][ $group ][ $key ]['editorControl'] ) && is_array( $doc['settings'][ $group ][ $key ]['editorControl'] )
				? $doc['settings'][ $group ][ $key ]['editorControl']
				: array();
			if ( isset( $control['unit'] ) ) {
				continue;
			}
			$control['unit'] = $unit;

			$doc['settings'][ $group ][ $key ]['editorControl'] = $control;
		}
		return $doc;
	}

	/**
	 * Fill editorDescription from settings-v2-editor-field-help.php when the main document omits it.
	 *
	 * @param array<string, mixed> $doc Full v2 document.
	 * @return array<string, mixed>
	 */
	private static function merge_editor_field_help_strings( array $doc ) {
		$help_file = __DIR__ . '/data/settings-v2-editor-field-help.php';
		if ( ! is_readable( $help_file ) ) {
			return $doc;
		}
		/** @var array<string, string> $flat */
		$flat = require $help_file;
		if ( ! is_array( $flat ) || empty( $flat ) ) {
			return $doc;
		}
		if ( ! isset( $doc['settings'] ) || ! is_array( $doc['settings'] ) ) {
			return $doc;
		}
		foreach ( $flat as $path => $text ) {
			$ref = self::split_grouped_path( $path );
			if ( null === $ref || ! is_string( $text ) || '' === $text ) {
				continue;
			}
			list( $group, $key ) = $ref;
			if ( ! isset( $doc['settings'][ $group ][ $key ] ) || ! is_array( $doc['settings'][ $group ][ $key ] ) ) {
				continue;
			}
			$field = &$doc['settings'][ $group ][ $key ];
			if ( ! empty( $field['editorDescription'] ) && is_string( $field['editorDescription'] ) ) {
				unset( $field );
				continue;
			}
			$field['editorDescription'] = $text;
			unset( $field );
		}
		return $doc;
	}

	/**
	 * Uncached tree under `settings` (not filtered — use Registry::get_schema() for filtered settings).
	 *
	 * @return array<string, array<string, array<string, mixed>>>
	 */
	public static function get_settings_tree_raw() {
		$doc = self::get_document();
		return isset( $doc['settings'] ) && is_array( $doc['settings'] ) ? $doc['settings'] : array();
	}

	/**
	 * English option labels for an enum field (`enumOptionLabels`).
	 *
	 * @param string $group Group id (e.g. `general`).
	 * @param string $key   Field key (e.g. `type`).
	 * @return array<string, string> Stored value => product name.
	 */
	public static function get_enum_option_labels( $group, $key ) {
		if ( ! is_string( $group ) || '' === $group || ! is_string( $key ) || '' === $key ) {
			return array();
		}
		$tree = self::get_settings_tree_raw();
		if ( ! isset( $tree[ $group ][ $key ] ) || ! is_array( $tree[ $group ][ $key ] ) ) {
			return array();
		}
		$map = isset( $tree[ $group ][ $key ]['enumOptionLabels'] ) && is_array( $tree[ $group ][ $key ]['enumOptionLabels'] )
			? $tree[ $group ][ $key ]['enumOptionLabels']
			: array();
		$out = array();
		foreach ( $map as $slug => $label ) {
			if ( ! is_string( $slug ) || '' === $slug || ! is_string( $label ) || '' === $label ) {
				continue;
			}
			$out[ $slug ] = $label;
		}
		return $out;
	}

	/**
	 * Remove keys used only by the settings editor export (labels, select option text, product gates). Keeps runtime / REST schema lean.
	 *
	 * @param array<string, array<string, mixed>> $settings Group => field key => definition.
	 * @return array<string, array<string, mixed>>
	 */
	public static function strip_editor_presentation_keys_from_settings( array $settings ) {
		$out = array();
		foreach ( $settings as $group => $fields ) {
			if ( ! is_array( $fields ) ) {
				$out[ $group ] = $fields;
				continue;
			}
			$out[ $group ] = array();
			foreach ( $fields as $key => $def ) {
				if ( is_array( $def ) && ! empty( $def['editorPresentationOnly'] ) ) {
					continue;
				}
				if ( ! is_array( $def ) ) {
					$out[ $group ][ $key ] = $def;
					continue;
				}
				$clean = $def;
				unset(
					$clean['editorLabel'],
					$clean['enumOptionLabels'],
					$clean['editorControl'],
					$clean['editorDescription'],
					$clean['editorTooltip'],
					$clean['proEnhancements'],
					$clean['editorOptionGroups'],
					$clean['editorGalleryTypeUpsell'],
					$clean['editorLightboxLiteUpsell'],
					$clean['editorShowInLite'],
					$clean['editorDisabledInLite'],
					$clean['editorOmitControlInLite'],
					$clean['editorOmitFromSettingsSidebar'],
					$clean['editorRequiresExtensionEnabled'],
					$clean['editorRequiresCompression'],
					$clean['editorPresentationOnly'],
					$clean['editorAdvancedOnly'],
					$clean['editorSidebarNestedPanel'],
					$clean['editorSidebarNestedOnly'],
					$clean['editorDisabledWhen']
				);
				$out[ $group ][ $key ] = $clean;
			}
		}
		return $out;
	}

	/**
	 * Reset cached document (tests / late-loaded overrides).
	 */
	public static function reset() {
		self::$document = null;
		self::$base     = null;
		self::$rejected = array();
	}
}
