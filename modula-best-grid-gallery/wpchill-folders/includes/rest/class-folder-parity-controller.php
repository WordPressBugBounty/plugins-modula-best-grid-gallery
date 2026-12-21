<?php
/**
 * REST: folder color and duplicate tree. Free: registered whatever the Folders entitlement.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folder_Parity_Controller
 */
final class Folder_Parity_Controller {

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
			'/folders/(?P<id>\d+)/color',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'set_color' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => array(
						'color' => array(
							'required'          => false,
							'type'              => 'string',
							'sanitize_callback' => 'sanitize_text_field',
						),
					),
				),
			)
		);

		register_rest_route(
			$namespace,
			'/folders/(?P<id>\d+)/duplicate',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'duplicate_tree' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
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
	 * @param object $request REST request.
	 * @return array|\WP_REST_Response|\WP_Error
	 */
	public static function set_color( $request ) {
		$result = Folders_Controller::service()->set_color(
			(int) $request['id'],
			$request->get_param( 'color' )
		);
		return self::respond( $result );
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_REST_Response|\WP_Error
	 */
	public static function duplicate_tree( $request ) {
		return self::respond( Folders_Controller::service()->duplicate_tree( (int) $request['id'] ) );
	}

	/**
	 * @param mixed $payload Payload or error.
	 * @return mixed
	 */
	private static function respond( $payload ) {
		if ( ( function_exists( 'is_wp_error' ) && is_wp_error( $payload ) ) || ( is_array( $payload ) && isset( $payload['code'], $payload['message'] ) ) ) {
			return $payload;
		}
		if ( function_exists( 'rest_ensure_response' ) ) {
			return rest_ensure_response( $payload );
		}
		return $payload;
	}
}
