<?php
/**
 * Other media-folder plugins that draw their own Media Library sidebar.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Admin;

use WPChill\Folders\Rest\Import_Controller;

defined( 'ABSPATH' ) || exit;

/**
 * Class Other_Folder_Sidebars
 *
 * When one of these plugins is active, the Media Library and the media modal
 * show its folder sidebar and not ours: two trees side by side leave the grid
 * too narrow and show different counts (folders-testing-945 ticket 08).
 */
final class Other_Folder_Sidebars {

	/**
	 * Filters the plugin list: id => array{label?: string, constants?: string[], functions?: string[], classes?: string[]}.
	 * An entry without a label takes the label of the Folders importer with its id; one with neither is ignored.
	 */
	const PLUGINS_FILTER = 'wpchill_folders_other_folder_sidebars';

	/**
	 * Filters whether our sidebar mounts anyway: (bool $force, string $plugin_id).
	 */
	const FORCE_FILTER = 'wpchill_folders_force_media_sidebar';

	/**
	 * What each plugin defines once it is loaded, keyed by its Folders importer's id; the importer
	 * names it. A plugin is active when any of its markers exists. Read from each plugin's main file:
	 * FileBird 6.5, HappyFiles 1.5, Real Media Library Lite 4.23 (its Pro build shares the code).
	 */
	const MARKERS = array(
		'filebird'   => array(
			'constants' => array( 'NJFB_VERSION' ),
			'classes'   => array( 'FileBird\Plugin' ),
		),
		'happyfiles' => array(
			'constants' => array( 'HAPPYFILES_VERSION' ),
			'classes'   => array( 'HappyFiles\Init' ),
		),
		'rml'        => array(
			'constants' => array( 'RML_FILE' ),
			'functions' => array( 'wp_rml_get_object_by_id' ),
			'classes'   => array( 'MatthiasWeb\RealMediaLibrary\Core' ),
		),
	);

	/**
	 * Whether our Media Library sidebar mounts, and the other plugin that keeps it off.
	 *
	 * @return array{mount: bool, otherPlugin: array{id: string, label: string}|null}
	 */
	public static function sidebar_state() {
		$other = self::active();
		if ( null === $other ) {
			return array(
				'mount'       => true,
				'otherPlugin' => null,
			);
		}

		return array(
			'mount'       => self::forced_on( $other['id'] ),
			'otherPlugin' => $other,
		);
	}

	/**
	 * The first listed plugin that is active.
	 *
	 * @return array{id: string, label: string}|null
	 */
	public static function active() {
		foreach ( self::plugins() as $id => $plugin ) {
			if ( self::is_loaded( $plugin ) ) {
				return array(
					'id'    => $id,
					'label' => $plugin['label'],
				);
			}
		}
		return null;
	}

	/**
	 * @param string $id Plugin id.
	 * @return bool
	 */
	private static function forced_on( $id ) {
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound -- self::FORCE_FILTER is 'wpchill_folders_force_media_sidebar'; PHPCS cannot resolve the constant.
		return function_exists( 'apply_filters' ) && true === apply_filters( self::FORCE_FILTER, false, $id );
	}

	/**
	 * The listed plugins with a label and their markers, after the site's filter.
	 *
	 * @return array<string, array{label: string, constants: string[], functions: string[], classes: string[]}>
	 */
	private static function plugins() {
		$listed = self::MARKERS;
		if ( function_exists( 'apply_filters' ) ) {
			// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound -- self::PLUGINS_FILTER is 'wpchill_folders_other_folder_sidebars'; PHPCS cannot resolve the constant.
			$listed = apply_filters( self::PLUGINS_FILTER, $listed );
		}
		if ( ! is_array( $listed ) ) {
			return array();
		}

		$importer_labels = Import_Controller::importer_labels();
		$plugins         = array();
		foreach ( $listed as $id => $entry ) {
			if ( ! is_string( $id ) || ! is_array( $entry ) ) {
				continue;
			}
			$label = self::label( $entry, isset( $importer_labels[ $id ] ) ? $importer_labels[ $id ] : '' );
			if ( '' === $label ) {
				continue;
			}
			$plugins[ $id ] = array(
				'label'     => $label,
				'constants' => self::names( $entry, 'constants' ),
				'functions' => self::names( $entry, 'functions' ),
				'classes'   => self::names( $entry, 'classes' ),
			);
		}
		return $plugins;
	}

	/**
	 * @param array  $entry          Listed entry.
	 * @param string $importer_label Label of the importer with the entry's id, or ''.
	 * @return string
	 */
	private static function label( array $entry, $importer_label ) {
		if ( isset( $entry['label'] ) && is_string( $entry['label'] ) && '' !== trim( $entry['label'] ) ) {
			return trim( $entry['label'] );
		}
		return (string) $importer_label;
	}

	/**
	 * @param array  $entry Listed entry.
	 * @param string $kind  constants|functions|classes.
	 * @return string[]
	 */
	private static function names( array $entry, $kind ) {
		if ( ! isset( $entry[ $kind ] ) || ! is_array( $entry[ $kind ] ) ) {
			return array();
		}
		return array_values(
			array_filter(
				$entry[ $kind ],
				static function ( $name ) {
					return is_string( $name ) && '' !== $name;
				}
			)
		);
	}

	/**
	 * The one detection rule: any marker exists. Classes are not autoloaded, so asking runs no
	 * other plugin's loader.
	 *
	 * @param array{constants: string[], functions: string[], classes: string[]} $plugin Listed plugin.
	 * @return bool
	 */
	private static function is_loaded( array $plugin ) {
		foreach ( $plugin['constants'] as $constant ) {
			if ( defined( $constant ) ) {
				return true;
			}
		}
		foreach ( $plugin['functions'] as $function ) {
			if ( function_exists( $function ) ) {
				return true;
			}
		}
		foreach ( $plugin['classes'] as $class ) {
			if ( class_exists( $class, false ) ) {
				return true;
			}
		}
		return false;
	}
}
