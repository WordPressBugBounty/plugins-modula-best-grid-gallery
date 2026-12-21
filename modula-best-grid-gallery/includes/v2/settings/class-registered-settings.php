<?php
/**
 * "Kept and ignored" for settings Modula Pro registers (ADR 0062, part 1).
 *
 * Lite presents some settings keys for Pro to register (`contributionKeys` in the
 * settings document). While a presented key is not registered, its stored value
 * is ignored where settings leave the server and kept where they are written.
 * Every other key, including ones no schema knows (album settings pass through
 * the public reads too), is left alone.
 *
 * @package Modula
 */

namespace Modula\V2\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Registration answers over one settings document.
 */
class Registered_Settings {

	/**
	 * Settings tree of the document: group => key => definition.
	 *
	 * @var array<string, array<string, mixed>>
	 */
	private $settings;

	/**
	 * Item field definitions: key => definition.
	 *
	 * @var array<string, mixed>
	 */
	private $items;

	/**
	 * Presented groups.
	 *
	 * @var array<int, string>
	 */
	private $groups;

	/**
	 * Presented single fields, `group.key`.
	 *
	 * @var array<int, string>
	 */
	private $fields;

	/**
	 * Presented paid values: `group.key` => array( 'values' => names, 'fallback'? => value ).
	 *
	 * @var array<string, array<string, mixed>>
	 */
	private $values;

	/**
	 * Presented item fields.
	 *
	 * @var array<int, string>
	 */
	private $item_keys;

	/**
	 * @param array<string, mixed> $document Merged settings document.
	 */
	public function __construct( array $document ) {
		$keys            = isset( $document['contributionKeys'] ) && is_array( $document['contributionKeys'] ) ? $document['contributionKeys'] : array();
		$this->settings  = isset( $document['settings'] ) && is_array( $document['settings'] ) ? $document['settings'] : array();
		$this->items     = isset( $document['items'] ) && is_array( $document['items'] ) ? $document['items'] : array();
		$this->groups    = array_values( (array) ( $keys['groups'] ?? array() ) );
		$this->fields    = array_values( (array) ( $keys['fields'] ?? array() ) );
		$this->values    = array_filter( (array) ( $keys['values'] ?? array() ), 'is_array' );
		$this->item_keys = array_values( (array) ( $keys['items'] ?? array() ) );
	}

	/**
	 * Grouped settings with unregistered fields removed and unregistered values replaced by
	 * their fallback. A presented group left with no registered key is removed.
	 *
	 * @param array<string, mixed> $grouped Grouped settings.
	 * @return array<string, mixed>
	 */
	public function reduce( array $grouped ) {
		foreach ( $this->groups as $group ) {
			if ( ! isset( $grouped[ $group ] ) || ! is_array( $grouped[ $group ] ) ) {
				continue;
			}
			$grouped[ $group ] = array_filter(
				$grouped[ $group ],
				function ( $key ) use ( $group ) {
					return $this->is_registered( $group, (string) $key );
				},
				ARRAY_FILTER_USE_KEY
			);
			if ( array() === $grouped[ $group ] ) {
				unset( $grouped[ $group ] );
			}
		}
		foreach ( $this->fields as $path ) {
			list( $group, $key ) = self::split( $path );
			if ( isset( $grouped[ $group ] ) && is_array( $grouped[ $group ] ) && ! $this->is_registered( $group, $key ) ) {
				unset( $grouped[ $group ][ $key ] );
			}
		}
		foreach ( array_keys( $this->values ) as $path ) {
			list( $group, $key ) = self::split( $path );
			if ( isset( $grouped[ $group ] ) && is_array( $grouped[ $group ] ) && array_key_exists( $key, $grouped[ $group ] ) && $this->is_unregistered_value( $path, $grouped[ $group ][ $key ] ) ) {
				$grouped[ $group ][ $key ] = $this->fallback( $path );
			}
		}
		return $grouped;
	}

	/**
	 * Flat settings reduced by the same rule, through the flat-to-grouped mapping. A flat
	 * key the mapping does not name is kept.
	 *
	 * @param array<string, mixed>                              $flat    Flat settings.
	 * @param array<string, array{group: string, key: string}> $mapping Flat key => grouped target.
	 * @return array<string, mixed>
	 */
	public function reduce_flat( array $flat, array $mapping ) {
		foreach ( $mapping as $flat_key => $target ) {
			if ( ! array_key_exists( $flat_key, $flat ) || ! isset( $target['group'], $target['key'] ) ) {
				continue;
			}
			$path = $target['group'] . '.' . $target['key'];
			if ( $this->is_unregistered_field( $target['group'], $target['key'] ) ) {
				unset( $flat[ $flat_key ] );
				continue;
			}
			if ( $this->is_unregistered_value( $path, $flat[ $flat_key ] ) ) {
				$flat[ $flat_key ] = $this->fallback( $path );
			}
		}
		return $flat;
	}

	/**
	 * A stored image row without its unregistered item fields.
	 *
	 * @param array<string, mixed> $row Image row.
	 * @return array<string, mixed>
	 */
	public function reduce_item( array $row ) {
		foreach ( $this->item_keys as $key ) {
			if ( array_key_exists( $key, $row ) && ! self::is_definition( $this->items[ $key ] ?? null ) ) {
				unset( $row[ $key ] );
			}
		}
		return $row;
	}

	/**
	 * Sanitized settings about to be stored, with what was stored for unregistered keys put back:
	 * the stored value of an unregistered field (the sanitizer keeps a presented one as plain
	 * data of any shape, or leaves it out),
	 * and the stored unregistered value of a registered field when the patch does not change it
	 * (the sanitizer replaces it with the default). An unregistered field the patch adds is not stored.
	 *
	 * @param array<string, mixed> $stored    Grouped settings before the write.
	 * @param array<string, mixed> $incoming  Grouped patch.
	 * @param array<string, mixed> $sanitized Sanitized settings to store.
	 * @return array<string, mixed>
	 */
	public function keep_unregistered( array $stored, array $incoming, array $sanitized ) {
		foreach ( $this->groups as $group ) {
			$keys = array_merge(
				array_keys( isset( $sanitized[ $group ] ) && is_array( $sanitized[ $group ] ) ? $sanitized[ $group ] : array() ),
				array_keys( isset( $stored[ $group ] ) && is_array( $stored[ $group ] ) ? $stored[ $group ] : array() )
			);
			foreach ( array_unique( $keys ) as $key ) {
				if ( ! $this->is_registered( $group, (string) $key ) ) {
					$sanitized = self::with_stored( $sanitized, $stored, $group, (string) $key );
				}
			}
		}
		foreach ( $this->fields as $path ) {
			list( $group, $key ) = self::split( $path );
			if ( ! $this->is_registered( $group, $key ) ) {
				$sanitized = self::with_stored( $sanitized, $stored, $group, $key );
			}
		}
		foreach ( array_keys( $this->values ) as $path ) {
			list( $group, $key ) = self::split( $path );
			if ( ! isset( $stored[ $group ] ) || ! is_array( $stored[ $group ] ) || ! array_key_exists( $key, $stored[ $group ] ) ) {
				continue;
			}
			$value     = $stored[ $group ][ $key ];
			$unchanged = ! isset( $incoming[ $group ] ) || ! is_array( $incoming[ $group ] ) || ! array_key_exists( $key, $incoming[ $group ] ) || $incoming[ $group ][ $key ] === $value;
			if ( $unchanged && $this->is_unregistered_value( $path, $value ) ) {
				$sanitized[ $group ][ $key ] = $value;
			}
		}
		return $sanitized;
	}

	/**
	 * `$sanitized` with `group.key` set to its stored value, or removed when nothing was stored.
	 *
	 * @param array<string, mixed> $sanitized Settings to store.
	 * @param array<string, mixed> $stored    Stored settings.
	 * @param string               $group     Group.
	 * @param string               $key       Key.
	 * @return array<string, mixed>
	 */
	private static function with_stored( array $sanitized, array $stored, $group, $key ) {
		if ( isset( $stored[ $group ] ) && is_array( $stored[ $group ] ) && array_key_exists( $key, $stored[ $group ] ) ) {
			$sanitized[ $group ][ $key ] = $stored[ $group ][ $key ];
			return $sanitized;
		}
		unset( $sanitized[ $group ][ $key ] );
		if ( isset( $sanitized[ $group ] ) && array() === $sanitized[ $group ] ) {
			unset( $sanitized[ $group ] );
		}
		return $sanitized;
	}

	/**
	 * The presented keys nobody registered, by name: the presentation stubs of a presented
	 * group, the presented single fields, and the presented values of a registered field.
	 * What an ability write is told needs Pro for (paid-code-to-pro 25). A key of a presented
	 * group that has no stub has no name in Lite, so it is not listed.
	 *
	 * @return array{fields: array<int, string>, values: array<string, array<int, string>>}
	 */
	public function unregistered() {
		$fields = array();
		foreach ( $this->groups as $group ) {
			$definitions = isset( $this->settings[ $group ] ) && is_array( $this->settings[ $group ] ) ? $this->settings[ $group ] : array();
			foreach ( $definitions as $key => $definition ) {
				if ( is_array( $definition ) && ! self::is_definition( $definition ) ) {
					$fields[] = $group . '.' . $key;
				}
			}
		}
		foreach ( $this->fields as $path ) {
			if ( $this->is_unregistered_field( ...self::split( $path ) ) ) {
				$fields[] = $path;
			}
		}
		$values = array();
		foreach ( $this->values as $path => $presented ) {
			$missing = array_values(
				array_filter(
					isset( $presented['values'] ) && is_array( $presented['values'] ) ? $presented['values'] : array(),
					function ( $value ) use ( $path ) {
						return $this->is_unregistered_value( $path, $value );
					}
				)
			);
			if ( array() !== $missing && $this->is_registered( ...self::split( $path ) ) ) {
				$values[ $path ] = $missing;
			}
		}
		return array(
			'fields' => array_values( array_unique( $fields ) ),
			'values' => $values,
		);
	}

	/**
	 * Whether `group.key` is a field Lite presents for Pro and nobody registered.
	 *
	 * @param string $group Group.
	 * @param string $key   Key.
	 * @return bool
	 */
	public function is_unregistered_field( $group, $key ) {
		return $this->is_presented_field( $group, $key ) && ! $this->is_registered( $group, $key );
	}

	/**
	 * Whether the document registers `group.key` (a definition that is not a presentation stub).
	 *
	 * @param string $group Group.
	 * @param string $key   Key.
	 * @return bool
	 */
	private function is_registered( $group, $key ) {
		return self::is_definition( $this->settings[ $group ][ $key ] ?? null );
	}

	/**
	 * Whether `group.key` is presented for Pro, as a field or inside a presented group.
	 *
	 * @param string $group Group.
	 * @param string $key   Key.
	 * @return bool
	 */
	private function is_presented_field( $group, $key ) {
		return in_array( $group, $this->groups, true ) || in_array( $group . '.' . $key, $this->fields, true );
	}

	/**
	 * Whether a value is one Lite presents on the field and nobody registered.
	 *
	 * @param string $path  `group.key`.
	 * @param mixed  $value Value.
	 * @return bool
	 */
	private function is_unregistered_value( $path, $value ) {
		if ( ! isset( $this->values[ $path ] ) || ! is_string( $value ) ) {
			return false;
		}
		$presented = isset( $this->values[ $path ]['values'] ) && is_array( $this->values[ $path ]['values'] ) ? $this->values[ $path ]['values'] : array();
		if ( ! in_array( $value, $presented, true ) ) {
			return false;
		}
		list( $group, $key ) = self::split( $path );
		$enum                = $this->settings[ $group ][ $key ]['enum'] ?? array();
		return ! in_array( $value, is_array( $enum ) ? $enum : array(), true );
	}

	/**
	 * The value sent in place of an unregistered one: the presentation entry's fallback, or the field default.
	 *
	 * @param string $path `group.key`.
	 * @return mixed
	 */
	private function fallback( $path ) {
		if ( array_key_exists( 'fallback', $this->values[ $path ] ) ) {
			return $this->values[ $path ]['fallback'];
		}
		list( $group, $key ) = self::split( $path );
		return $this->settings[ $group ][ $key ]['default'] ?? null;
	}

	/**
	 * @param mixed $definition Field definition.
	 * @return bool
	 */
	private static function is_definition( $definition ) {
		return is_array( $definition ) && empty( $definition['editorPresentationOnly'] );
	}

	/**
	 * @param string $path `group.key`.
	 * @return array{0: string, 1: string}
	 */
	private static function split( $path ) {
		$parts = explode( '.', (string) $path, 2 );
		return array( $parts[0], $parts[1] ?? '' );
	}
}
