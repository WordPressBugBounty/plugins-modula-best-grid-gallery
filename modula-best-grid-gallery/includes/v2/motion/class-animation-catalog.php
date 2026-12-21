<?php
/**
 * Read side of the animation catalog (data/animation-catalog.php): the hover
 * builder primitives, the entrance motions, the built-in presets and the
 * curated Motion menus.
 *
 * @package Modula
 */

namespace Modula\V2\Motion;

use Modula\V2\Settings\Settings_Schema_Document;

defined( 'ABSPATH' ) || exit;

/**
 * Settings schema enums, the sanitizer, the hover builder policy and the
 * frontend read the catalog through this class. The editor reads the same
 * data from the generated `modula-animation-catalog.js`, and the gallery
 * runtime (visitor and preview) its `runtime_data()` projection.
 */
final class Animation_Catalog {
	/**
	 * Gallery types value meaning "every gallery type".
	 */
	public const ALL_TYPES = 'all';

	/**
	 * Key of a menu's `recommended` table that covers every gallery type the
	 * table does not list.
	 */
	public const OTHER_TYPES = 'others';

	/**
	 * The setting whose paid values carry the hover presets Modula Pro registers.
	 */
	public const HOVER_CHOICE = 'motion.hover';

	/**
	 * @var array<string,mixed>|null
	 */
	private static $data = null;

	/**
	 * @var array<string,array<string,mixed>>|null
	 */
	private static $hover_builders = null;

	/**
	 * @var array<string,array<string,mixed>>|null
	 */
	private static $legacy_hover_builders = null;

	/**
	 * @var array<string,array<string,mixed>>|null
	 */
	private static $contributed_hover = null;

	/**
	 * The whole catalog, as data/animation-catalog.php declares it.
	 *
	 * @return array{primitives:array<string,array{builderFields:array<int,string>,items:array<int,array<string,mixed>>}>,speeds:array<string,float>,presets:array<int,array<string,mixed>>,menus:array<string,array<string,mixed>>}
	 */
	public static function data(): array {
		if ( null === self::$data ) {
			self::$data = require __DIR__ . '/data/animation-catalog.php';
		}
		return self::$data;
	}

	/**
	 * @return array<string,float> The Motion speed's scale on entrance durations and delays, keyed by `motion.speed`.
	 */
	public static function speeds(): array {
		return self::data()['speeds'];
	}

	/**
	 * What the gallery runtime (apps/gallery-shared) needs to play a stored
	 * Motion choice, without labels: the preset ids and recommendations that
	 * resolve a choice, the entrance tracks each entrance preset plays, the
	 * builder each hover preset plays and the builder keys that stay the
	 * stored builder's (Motion_Settings::played_hover_builder()), the hover
	 * presets that show the social icons inline, the card treatments that
	 * follow the pointer, and the speeds. Written to
	 * apps/gallery-shared/motion/modula-motion-runtime.json for the visitor
	 * and preview bundles.
	 *
	 * @return array{presetIds:array<string,array<int,string>>,recommended:array<string,array<string,string>>,entrances:array<string,array<int,array<string,mixed>>>,hoverBuilders:array<string,array<string,mixed>>,storedBuilderKeys:array<int,string>,inlineSocialHovers:array<int,string>,premiumHovers:array<int,string>,pointerCards:array<int,string>,speeds:array<string,float>}
	 */
	public static function runtime_data(): array {
		$motions   = array_column( self::primitives( 'entrance' ), 'tracks', 'id' );
		$entrances = array();
		foreach ( self::presets( 'entrance' ) as $id => $preset ) {
			$motion = $preset['composition']['entrance'] ?? '';
			if ( isset( $motions[ $motion ] ) ) {
				$entrances[ $id ] = $motions[ $motion ];
			}
		}
		$preset_ids  = array();
		$recommended = array();
		foreach ( array_keys( self::data()['menus'] ) as $kind ) {
			$preset_ids[ $kind ]  = array_keys( self::presets( $kind ) );
			$recommended[ $kind ] = self::data()['menus'][ $kind ]['recommended'];
		}
		$pointer_cards = array_filter(
			self::primitives( 'card' ),
			static function ( array $card ): bool {
				return true === ( $card['followsPointer'] ?? false );
			}
		);
		return array(
			'presetIds'          => $preset_ids,
			'recommended'        => $recommended,
			'entrances'          => $entrances,
			'hoverBuilders'      => self::hover_builders(),
			'storedBuilderKeys'  => Motion_Settings::STORED_BUILDER_KEYS,
			'inlineSocialHovers' => self::inline_social_hover_ids(),
			// Names only: a premium choice Pro did not register plays `auto`, as the reducer sends it.
			'premiumHovers'      => array_keys( self::premium_hover_names() ),
			'pointerCards'       => array_column( $pointer_cards, 'id' ),
			'speeds'             => self::speeds(),
		);
	}

	/**
	 * The builder each hover preset plays. Cached: the frontend asks once per
	 * gallery item.
	 *
	 * @return array<string,array<string,mixed>> Keyed by preset id, in catalog order.
	 */
	public static function hover_builders(): array {
		if ( null !== self::$hover_builders ) {
			return self::$hover_builders;
		}
		$builders = array_map(
			static function ( array $preset ): array {
				return $preset['composition']['builder'];
			},
			self::presets( 'hover' )
		);
		if ( self::hover_presets_final() ) {
			self::$hover_builders = $builders;
		}
		return $builders;
	}

	/**
	 * The builder each hover preset with older slot positions also plays at
	 * those positions (`composition.legacySlotPositions`: the simple moves, at
	 * the default builder's slots before they moved to the bottom).
	 *
	 * @return array<string,array<string,mixed>> Keyed by preset id, in catalog order.
	 */
	public static function legacy_hover_builders(): array {
		if ( null !== self::$legacy_hover_builders ) {
			return self::$legacy_hover_builders;
		}
		// Lite's own simple moves only: a contributed row carries no legacy slots.
		self::$legacy_hover_builders = array();
		foreach ( self::data()['presets'] as $preset ) {
			if ( 'hover' === $preset['kind'] && isset( $preset['composition']['legacySlotPositions'] ) ) {
				self::$legacy_hover_builders[ $preset['id'] ] = array_merge( $preset['composition']['builder'], array( 'slotPositions' => $preset['composition']['legacySlotPositions'] ) );
			}
		}
		return self::$legacy_hover_builders;
	}

	/**
	 * @param string $kind Primitive kind: `card`, `graphic`, `layer` or `entrance`.
	 * @return array<int,array<string,mixed>> The kind's primitives in menu order; empty for an unknown kind.
	 */
	public static function primitives( string $kind ): array {
		return self::data()['primitives'][ $kind ]['items'] ?? array();
	}

	/**
	 * @param string $kind Primitive kind.
	 * @return array<int,string>
	 */
	public static function primitive_ids( string $kind ): array {
		return array_column( self::primitives( $kind ), 'id' );
	}

	/**
	 * Allowed values of a `hover.builder` key that stores a primitive id
	 * (`cardTreatment`, `graphicElement`, `titleEnter`, …).
	 *
	 * @param string $field Builder key.
	 * @return array<int,string> Empty when no primitive kind owns the key.
	 */
	public static function builder_field_ids( string $field ): array {
		foreach ( self::data()['primitives'] as $kind => $definition ) {
			if ( in_array( $field, $definition['builderFields'], true ) ) {
				return self::primitive_ids( $kind );
			}
		}
		return array();
	}

	/**
	 * A kind's presets: Lite's own rows, then for `hover` the rows Modula Pro
	 * registered (contributed_hover_presets()). Every reader (the Motion
	 * choices, the played builder, the hover builder policy, the runtime
	 * projection) goes through here, so none keeps a list of its own.
	 *
	 * @param string $kind Preset kind: `hover` or `entrance`.
	 * @return array<string,array<string,mixed>> Presets keyed by id, in catalog order.
	 */
	public static function presets( string $kind ): array {
		$registered = 'hover' === $kind ? self::contributed_hover_presets() : array();
		$presets    = array();
		foreach ( self::data()['presets'] as $preset ) {
			if ( $kind !== $preset['kind'] ) {
				continue;
			}
			if ( true === ( $preset['premium'] ?? false ) ) {
				// A premium name: Pro's row in its place, else nothing.
				if ( isset( $registered[ $preset['id'] ] ) ) {
					$presets[ $preset['id'] ] = $registered[ $preset['id'] ];
				}
				continue;
			}
			$presets[ $preset['id'] ] = $preset;
		}
		return $presets;
	}

	/**
	 * The premium hover presets by name, whether or not Pro registered them:
	 * the values of `motion.hover` Lite presents for Modula Pro
	 * (settings-v2-contribution-keys.php), and the upsell's labels. A stored
	 * one is kept through a save without Pro.
	 *
	 * @return array<string,string> Label keyed by preset id.
	 */
	public static function premium_hover_names(): array {
		$names = array();
		foreach ( self::data()['presets'] as $preset ) {
			if ( true === ( $preset['premium'] ?? false ) ) {
				$names[ $preset['id'] ] = $preset['label'];
			}
		}
		return $names;
	}

	/**
	 * The hover presets Modula Pro registered, whole (the editor merges them
	 * into its compiled catalog).
	 *
	 * @return array<int,array<string,mixed>> Catalog rows, in registration order.
	 */
	public static function registered_hover_presets(): array {
		return array_values( self::contributed_hover_presets() );
	}

	/**
	 * Registered hover presets in the gallery runtime's shape (runtime_data()'s
	 * `hoverBuilders` and `inlineSocialHovers`, one row per preset), which the
	 * compiled runtime JSON does not carry: every one for the editor preview,
	 * or the one a visitor gallery plays.
	 *
	 * @param string|null $played Preset id the gallery plays; null for every registered one.
	 * @return array<string,array{builder:array<string,mixed>,inlineSocial:bool}> Keyed by preset id.
	 */
	public static function registered_hover_runtime( ?string $played = null ): array {
		$runtime = array();
		foreach ( self::contributed_hover_presets() as $id => $preset ) {
			if ( null !== $played && $played !== $id ) {
				continue;
			}
			$runtime[ $id ] = array(
				'builder'      => $preset['composition']['builder'],
				'inlineSocial' => $preset['inlineSocial'],
			);
		}
		return $runtime;
	}

	/**
	 * Forget the cached reads (tests start a new request with it).
	 */
	public static function reset(): void {
		self::$data                  = null;
		self::$hover_builders        = null;
		self::$legacy_hover_builders = null;
		self::$contributed_hover     = null;
	}

	/**
	 * The premium hover presets, as Modula Pro registers them (ADR 0062, part 1):
	 * each is the metadata of a paid value of `motion.hover` that Lite presents
	 * by name (settings-v2-contribution-keys.php), `{ label, preset: { description,
	 * galleryTypes, inlineSocial, composition: { builder, hover } } }`. A row whose
	 * shape differs from Lite's own is left out (valid_contributed_row()).
	 *
	 * @return array<string,array<string,mixed>> Keyed by preset id, in registration order.
	 */
	private static function contributed_hover_presets(): array {
		if ( null !== self::$contributed_hover ) {
			return self::$contributed_hover;
		}
		if ( ! class_exists( Settings_Schema_Document::class ) ) {
			return array();
		}
		$rows = array();
		foreach ( Settings_Schema_Document::contributed_values( self::HOVER_CHOICE ) as $id => $entry ) {
			$row = self::contributed_hover_row( (string) $id, $entry );
			if ( null !== $row ) {
				$rows[ $row['id'] ] = $row;
			}
		}
		// Until the document is final (Pro may not have registered yet) the answer is not kept.
		if ( Settings_Schema_Document::is_final() ) {
			self::$contributed_hover = $rows;
		}
		return $rows;
	}

	/**
	 * Whether the contributed rows are read for good, so a cache built from presets() may be kept.
	 */
	private static function hover_presets_final(): bool {
		return null !== self::$contributed_hover || ! class_exists( Settings_Schema_Document::class );
	}

	/**
	 * A catalog row from a contributed `motion.hover` value entry.
	 *
	 * @param string $id    Preset id (the value).
	 * @param mixed  $entry `{ label, preset }`.
	 * @return array<string,mixed>|null Null when the entry carries no valid row.
	 */
	private static function contributed_hover_row( string $id, $entry ): ?array {
		$row = is_array( $entry ) ? ( $entry['preset'] ?? null ) : null;
		if ( ! is_array( $row ) || ! is_string( $entry['label'] ?? null ) || ! self::valid_contributed_row( $row ) ) {
			return null;
		}
		return array(
			'id'           => $id,
			'kind'         => 'hover',
			'label'        => $entry['label'],
			'description'  => $row['description'],
			'galleryTypes' => $row['galleryTypes'],
			'pro'          => true,
			'inlineSocial' => $row['inlineSocial'],
			'composition'  => array(
				'builder' => $row['composition']['builder'],
				'hover'   => $row['composition']['hover'],
			),
		);
	}

	/**
	 * A contributed row has the shape of Lite's own: a description, gallery
	 * types, an inlineSocial flag, a builder with exactly the keys of Lite's
	 * preset builders whose primitive ids the catalog knows and whose timings
	 * are whole milliseconds, and the overlay colour and opacity.
	 *
	 * @param array<string,mixed> $row Contributed `preset`.
	 */
	private static function valid_contributed_row( array $row ): bool {
		$builder = $row['composition']['builder'] ?? null;
		$hover   = $row['composition']['hover'] ?? null;
		$types   = $row['galleryTypes'] ?? null;
		if ( ! is_string( $row['description'] ?? null ) || ! is_bool( $row['inlineSocial'] ?? null ) || ! is_array( $builder ) || ! is_array( $hover ) ) {
			return false;
		}
		if ( self::ALL_TYPES !== $types && ! ( is_array( $types ) && array_filter( $types, 'is_string' ) === $types ) ) {
			return false;
		}
		if ( ! is_string( $hover['hoverColor'] ?? null ) || ! is_int( $hover['hoverOpacity'] ?? null ) ) {
			return false;
		}
		return self::valid_contributed_builder( $builder );
	}

	/**
	 * @param array<string,mixed> $builder Contributed `composition.builder`.
	 */
	private static function valid_contributed_builder( array $builder ): bool {
		$reference = self::data()['presets'][0]['composition']['builder'];
		$keys      = array_keys( $builder );
		$expected  = array_keys( $reference );
		sort( $keys );
		sort( $expected );
		if ( $keys !== $expected ) {
			return false;
		}
		foreach ( $builder as $key => $value ) {
			$ids = self::builder_field_ids( $key );
			if ( array() !== $ids && ! in_array( $value, $ids, true ) ) {
				return false;
			}
			if ( 'Ms' === substr( $key, -2 ) && ! ( is_int( $value ) && $value >= 0 ) ) {
				return false;
			}
			if ( gettype( $value ) !== gettype( $reference[ $key ] ) ) {
				return false;
			}
		}
		return self::valid_slot_positions( $builder['slotPositions'] );
	}

	/**
	 * @param array<string,mixed> $slots `slotPositions`: title, caption and social, each `{ x, y }` in percent.
	 */
	private static function valid_slot_positions( array $slots ): bool {
		$names = array_keys( $slots );
		sort( $names );
		if ( array( 'caption', 'social', 'title' ) !== $names ) {
			return false;
		}
		foreach ( $slots as $slot ) {
			if ( ! is_array( $slot ) || array( 'x', 'y' ) !== array_keys( $slot ) ) {
				return false;
			}
			foreach ( $slot as $percent ) {
				if ( ! is_int( $percent ) || $percent < 0 || $percent > 100 ) {
					return false;
				}
			}
		}
		return true;
	}

	/**
	 * @param string $kind Preset kind.
	 * @return array<int,string> Ids of the kind's presets that need Compatible Pro, in catalog order.
	 */
	public static function pro_preset_ids( string $kind ): array {
		$pro = array();
		foreach ( self::presets( $kind ) as $id => $preset ) {
			if ( true === $preset['pro'] ) {
				$pro[] = $id;
			}
		}
		return $pro;
	}

	/**
	 * @return array<int,string> Ids of the hover presets that show the social icons inline whatever the desktop folding (`inlineSocial`), in catalog order.
	 */
	public static function inline_social_hover_ids(): array {
		$inline = array();
		foreach ( self::presets( 'hover' ) as $id => $preset ) {
			if ( true === $preset['inlineSocial'] ) {
				$inline[] = $id;
			}
		}
		return $inline;
	}

	/**
	 * The curated Motion menu for a kind: the entries that exist in the
	 * catalog today, in menu order. Entries a later ticket still has to add
	 * (`pending`) are left out.
	 *
	 * @param string $kind `hover` or `entrance`.
	 * @return array<int,array{id:string,label:string}>
	 */
	public static function menu( string $kind ): array {
		$items = self::data()['menus'][ $kind ]['items'] ?? array();
		$menu  = array();
		foreach ( $items as $item ) {
			if ( isset( $item['pending'] ) ) {
				continue;
			}
			$menu[] = array(
				'id'    => $item['id'],
				'label' => $item['label'],
			);
		}
		return $menu;
	}

	/**
	 * The preset the Motion menu recommends for a gallery type: its row in the
	 * menu's `recommended` table, else the `others` row. The id may still be
	 * a planned (pending) entry.
	 *
	 * @param string $kind         `hover` or `entrance`.
	 * @param string $gallery_type `general.type`.
	 * @return string Preset id; empty for an unknown menu.
	 */
	public static function recommended( string $kind, string $gallery_type ): string {
		$table = self::data()['menus'][ $kind ]['recommended'] ?? array();
		return $table[ $gallery_type ] ?? $table[ self::OTHER_TYPES ] ?? '';
	}

	/**
	 * @param string $kind         `hover` or `entrance`.
	 * @param string $gallery_type `general.type`.
	 * @return bool The Motion menu for this kind is hidden for the gallery type.
	 */
	public static function menu_hidden_for_type( string $kind, string $gallery_type ): bool {
		return in_array( $gallery_type, self::menu_hidden_types( $kind ), true );
	}

	/**
	 * @param string $kind `hover` or `entrance`.
	 * @return array<int,string> Gallery types the Motion menu for this kind is hidden for.
	 */
	public static function menu_hidden_types( string $kind ): array {
		return self::data()['menus'][ $kind ]['hiddenForTypes'] ?? array();
	}

	/**
	 * @param array<string,mixed> $entry        A primitive or a preset.
	 * @param string              $gallery_type `general.type`.
	 * @return bool
	 */
	public static function supports_type( array $entry, string $gallery_type ): bool {
		$types = $entry['galleryTypes'] ?? array();
		return self::ALL_TYPES === $types || ( is_array( $types ) && in_array( $gallery_type, $types, true ) );
	}
}
