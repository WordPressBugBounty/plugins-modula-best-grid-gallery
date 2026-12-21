<?php
/**
 * REST: per-site favorites on foldable objects.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Favorites\Favorite_Service;
use WPChill\Folders\Favorites\Wpdb_Favorite_Repository;

defined( 'ABSPATH' ) || exit;

/**
 * Class Favorites_Controller
 */
final class Favorites_Controller {

	/**
	 * @var Favorite_Service|null
	 */
	private static $service = null;

	/**
	 * @return void
	 */
	public static function register_routes() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		$namespace = WPCHILL_FOLDERS_REST_NAMESPACE;
		$args      = array(
			'object_id'   => array(
				'required'          => true,
				'type'              => 'integer',
				'sanitize_callback' => 'absint',
			),
			'object_type' => array(
				'required'          => false,
				'type'              => 'string',
				'default'           => 'attachment',
				'sanitize_callback' => 'sanitize_key',
			),
		);

		register_rest_route(
			$namespace,
			'/favorites',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'list_favorites' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => array(
						'object_type' => array(
							'required'          => false,
							'type'              => 'string',
							'default'           => 'attachment',
							'sanitize_callback' => 'sanitize_key',
						),
					),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'star_favorite' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => $args,
				),
				array(
					'methods'             => 'DELETE',
					'callback'            => array( __CLASS__, 'unstar_favorite' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => $args,
				),
			)
		);
	}

	/**
	 * @return bool|\WP_Error
	 */
	public static function can_manage() {
		return Status_Controller::can_view_status();
	}

	/**
	 * @return Favorite_Service
	 */
	public static function service() {
		if ( null === self::$service ) {
			self::$service = new Favorite_Service( new Wpdb_Favorite_Repository() );
		}
		return self::$service;
	}

	/**
	 * @param Favorite_Service $service Service override (tests).
	 * @return void
	 */
	public static function set_service( Favorite_Service $service ) {
		self::$service = $service;
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_REST_Response
	 */
	public static function list_favorites( $request ) {
		$payload = self::service()->list_payload( $request->get_param( 'object_type' ) );
		return self::respond( $payload );
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_REST_Response|\WP_Error
	 */
	public static function star_favorite( $request ) {
		$result = self::service()->star(
			array(
				'object_id'   => $request->get_param( 'object_id' ),
				'object_type' => $request->get_param( 'object_type' ),
			)
		);
		return self::respond( $result );
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_REST_Response|\WP_Error
	 */
	public static function unstar_favorite( $request ) {
		$result = self::service()->unstar(
			array(
				'object_id'   => $request->get_param( 'object_id' ),
				'object_type' => $request->get_param( 'object_type' ),
			)
		);
		return self::respond( $result );
	}

	/**
	 * @param mixed $payload Payload or error.
	 * @return mixed
	 */
	private static function respond( $payload ) {
		if ( function_exists( 'rest_ensure_response' ) ) {
			return rest_ensure_response( $payload );
		}
		return $payload;
	}
}
