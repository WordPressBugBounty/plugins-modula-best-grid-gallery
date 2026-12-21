<?php
/**
 * Modula v2 settings registry.
 * Loads schema (grouped settings definition) and allows extensions to register extra groups/keys.
 *
 * @package Modula
 */

namespace Modula\V2\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Class Registry
 */
class Registry {

	/**
	 * Cached schema (settings groups + key definitions with type/default).
	 *
	 * @var array<string, array<string, array>>|null
	 */
	private static $schema = null;

	/**
	 * Registration answers over the final document.
	 *
	 * @var Registered_Settings|null
	 */
	private static $registered = null;

	/**
	 * Path to generated schema JSON (tooling / React / docs — not the PHP runtime source).
	 * Created by `npm run generate:settings-schemas`; not tracked in git.
	 *
	 * @return string
	 */
	public static function get_schema_path() {
		return defined( 'MODULA_PATH' )
			? MODULA_PATH . 'apps/gallery-editor/generated/modula-settings-schema-v2.json'
			: '';
	}

	/**
	 * Get full schema: [ 'settings' => [ group => [ key => [ 'type' => ..., 'default' => ..., 'enum' => ... ] ] ], 'items' => ... ].
	 * Merged with extensions via filter modula_v2_settings_schema.
	 *
	 * @return array
	 */
	public static function get_schema() {
		if ( null !== self::$schema ) {
			return self::$schema;
		}
		$raw = Settings_Schema_Document::strip_editor_presentation_keys_from_settings(
			Settings_Schema_Document::get_settings_tree_raw()
		);
		/**
		 * Filter: extend or override v2 settings schema (e.g. from Pro extensions).
		 *
		 * @param array $schema Associative array: group => [ key => [ 'type' => 'string'|'integer'|'boolean'|'array'|'object', 'default' => ..., 'enum' => [...] ] ]
		 */
		$schema = apply_filters( 'modula_v2_settings_schema', $raw );
		// A schema built before Pro's contributions could be read is not kept for the request.
		if ( Settings_Schema_Document::is_final() ) {
			self::$schema = $schema;
		}
		return $schema;
	}

	/**
	 * Get definition for one key in a group (type, default, enum).
	 *
	 * @param string $group Group name.
	 * @param string $key   Key name (camelCase).
	 * @return array{type?: string, default?: mixed, enum?: array}|null
	 */
	public static function get_key_definition( $group, $key ) {
		$schema = self::get_schema();
		if ( ! isset( $schema[ $group ][ $key ] ) || ! is_array( $schema[ $group ][ $key ] ) ) {
			return null;
		}
		$def = $schema[ $group ][ $key ];
		$out = array();
		if ( isset( $def['type'] ) ) {
			$out['type'] = $def['type'];
		}
		if ( array_key_exists( 'default', $def ) ) {
			$out['default'] = $def['default'];
		}
		if ( ! empty( $def['enum'] ) && is_array( $def['enum'] ) ) {
			$out['enum'] = $def['enum'];
		}
		if ( ! empty( $def['minimum'] ) ) {
			$out['minimum'] = $def['minimum'];
		}
		if ( ! empty( $def['maximum'] ) ) {
			$out['maximum'] = $def['maximum'];
		}
		return $out;
	}

	/**
	 * What the settings document registers, for "kept and ignored" (ADR 0062, part 1).
	 *
	 * @return Registered_Settings
	 */
	public static function registered() {
		if ( null !== self::$registered ) {
			return self::$registered;
		}
		$registered = new Registered_Settings( Settings_Schema_Document::get_document() );
		if ( Settings_Schema_Document::is_final() ) {
			self::$registered = $registered;
		}
		return $registered;
	}

	/**
	 * The reducer: grouped settings with the fields nobody registered removed and unregistered
	 * values replaced by their fallback. Settings Lite does not present for Pro are untouched.
	 * Runs where settings leave the server: the visitor payload and the public settings reads.
	 *
	 * @param array<string, mixed> $grouped Grouped settings.
	 * @return array<string, mixed>
	 */
	public static function registered_only( array $grouped ) {
		return self::registered()->reduce( $grouped );
	}

	/**
	 * The reducer for flat `modula-settings`, through the field registry's mapping.
	 *
	 * @param array<string, mixed> $flat Flat settings.
	 * @return array<string, mixed>
	 */
	public static function registered_only_flat( array $flat ) {
		return self::registered()->reduce_flat( $flat, Field_Registry::get_flat_to_grouped_mapping() );
	}

	/**
	 * The reducer for one stored image row.
	 *
	 * @param array<string, mixed> $row Image row.
	 * @return array<string, mixed>
	 */
	public static function registered_item( array $row ) {
		return self::registered()->reduce_item( $row );
	}

	/**
	 * Reset cached schema (e.g. after tests or when extensions load late).
	 */
	public static function reset() {
		self::$schema     = null;
		self::$registered = null;
		Settings_Schema_Document::reset();
	}
}
