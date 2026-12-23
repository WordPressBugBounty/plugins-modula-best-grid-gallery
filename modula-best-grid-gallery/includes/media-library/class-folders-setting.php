<?php
/**
 * The "Media Library folders" setting: whether media folders show in wp-admin.
 *
 * @package Modula
 */

namespace Modula\Media_Library;

defined( 'ABSPATH' ) || exit;

/**
 * Owns the stored option and its default. Modula Settings draws the toggle; the
 * folders library gets the answer as `media_ui` in its host config.
 */
final class Folders_Setting {

	const OPTION = 'modula_media_library';

	const FOLDERS = 'folders';

	/**
	 * On until the site turns it off.
	 *
	 * @return bool
	 */
	public static function enabled() {
		$stored = get_option( self::OPTION, array() );
		if ( ! is_array( $stored ) || ! isset( $stored[ self::FOLDERS ] ) ) {
			return true;
		}

		return (bool) $stored[ self::FOLDERS ];
	}
}
