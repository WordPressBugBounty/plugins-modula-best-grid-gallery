<?php
/**
 * REST: library status (transport smoke test).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Config;
use WPChill\Folders\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * Class Status_Controller
 */
final class Status_Controller {

	/**
	 * @return void
	 */
	public static function register_routes() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		$namespace = WPCHILL_FOLDERS_REST_NAMESPACE;

		register_rest_route(
			$namespace,
			'/status',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_status' ),
				'permission_callback' => array( __CLASS__, 'can_view_status' ),
			)
		);
	}

	/**
	 * @return bool|\WP_Error
	 */
	public static function can_view_status() {
		$capability = 'upload_files';
		if ( Plugin::is_loaded() ) {
			$capability = Plugin::instance()->config()->capability();
		}

		if ( function_exists( 'current_user_can' ) && ! current_user_can( $capability ) ) {
			return new \WP_Error(
				'wpchill_folders_forbidden',
				__( 'Sorry, you are not allowed to access WPChill Folders.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}

		return true;
	}

	/**
	 * Permission for site-wide storage work: the connections and their failures, the storage check,
	 * its repairs and notice. The host's storage capability on top of the folders capability, so a
	 * host that narrows either narrows this one too. A single attachment's own storage routes keep
	 * can_view_status() and their per-attachment checks.
	 *
	 * @return bool|\WP_Error
	 */
	public static function can_manage_storage() {
		$folders = self::can_view_status();
		if ( true !== $folders ) {
			return $folders;
		}

		$capability = Plugin::is_loaded() ? Plugin::instance()->config()->storage_capability() : Config::DEFAULT_STORAGE_CAPABILITY;
		if ( function_exists( 'current_user_can' ) && ! current_user_can( $capability ) ) {
			return new \WP_Error(
				'wpchill_folders_forbidden',
				__( 'Sorry, you are not allowed to manage storage.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}

		return true;
	}

	/**
	 * @return \WP_REST_Response|array
	 */
	public static function get_status() {
		$payload = self::get_status_payload();

		if ( class_exists( '\WP_REST_Response', false ) ) {
			return new \WP_REST_Response( $payload, 200 );
		}

		return $payload;
	}

	/**
	 * Observable status document for the REST seam (also used by CLI tests).
	 *
	 * @return array
	 */
	public static function get_status_payload() {
		$version = defined( 'WPCHILL_FOLDERS_VERSION' ) ? WPCHILL_FOLDERS_VERSION : '0.0.0';
		$storage = false;
		$folders = false;
		if ( Plugin::is_loaded() ) {
			$storage = Plugin::instance()->config()->storage();
			$folders = Plugin::instance()->config()->folders();
		}

		return array(
			'ok'        => true,
			'namespace' => WPCHILL_FOLDERS_REST_NAMESPACE,
			'version'   => $version,
			'storage'   => $storage,
			'folders'   => $folders,
		);
	}
}
