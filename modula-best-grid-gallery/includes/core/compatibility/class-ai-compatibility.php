<?php
namespace Modula\Compatibility;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Ai_Compatibility {

	/** The former Modula ImageSEO add-on, whose features are now in Modula. */
	const IMAGESEO_PLUGIN = 'modula-imageseo/modula-imageseo.php';

	/** Notification that asks the user to deactivate the add-on. */
	const IMAGESEO_NOTICE = 'modula-imageseo-active';

	public function __construct() {
		add_action( 'admin_init', array( $this, 'check_imageseo_plugin' ) );
	}

	/**
	 * While Modula ImageSEO is active, carry its API key over and ask the user to
	 * deactivate it. Modula never deactivates it itself: only the user changes
	 * which plugins are active (WordPress.org plugin guidelines).
	 *
	 * @return void
	 */
	public function check_imageseo_plugin() {
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		if ( ! class_exists( '\Modula_Notifications' ) ) {
			require_once MODULA_PATH . 'includes/admin/notifications/class-modula-notifications.php';
		}

		if ( ! is_plugin_active( self::IMAGESEO_PLUGIN ) ) {
			\WPChill_Notifications::remove_notification( self::IMAGESEO_NOTICE );
			return;
		}

		self::copy_imageseo_key();

		// The notice is stored once; checking first keeps admin_init free of a write per page load.
		if ( false !== get_option( \WPChill_Notifications::$notification_prefix . self::IMAGESEO_NOTICE ) ) {
			return;
		}

		$notice = array(
			'title'   => __( 'Modula ImageSEO is no longer needed', 'modula-best-grid-gallery' ),
			'message' => __( 'Its features are now included in Modula. Please deactivate the Modula ImageSEO plugin from the Plugins page; you can then delete it.', 'modula-best-grid-gallery' ),
			'status'  => 'warning',
		);

		\Modula_Notifications::add_notification( self::IMAGESEO_NOTICE, $notice );
	}

	/**
	 * Copy the ImageSEO API key into Modula when Modula has none, so a key the
	 * user saved in Modula is never overwritten.
	 *
	 * @return void
	 */
	private static function copy_imageseo_key() {
		$key = get_option( 'imageseo_api_key', null );
		if ( empty( $key ) || ! empty( get_option( 'modula_ai_api_key', '' ) ) ) {
			return;
		}

		update_option( 'modula_ai_api_key', $key );
	}
}
