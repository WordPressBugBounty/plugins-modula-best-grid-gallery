<?php
/**
 * Translations of the library's bundles.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Admin;

use WPChill\Folders\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * Class Script_Translations
 *
 * A bundle's strings load under the text domain the host passed to
 * wpchill_folders_init(): a host builds the library with its own domain (Modula
 * rewrites `wpchill-folders` to its own when it builds and ships the library),
 * so the library names no host.
 */
final class Script_Translations {

	/**
	 * @param string $handle Enqueued script handle.
	 * @return void
	 */
	public static function set( $handle ) {
		if ( ! function_exists( 'wp_set_script_translations' ) || ! Plugin::is_loaded() ) {
			return;
		}
		wp_set_script_translations( $handle, Plugin::instance()->config()->text_domain() );
	}
}
