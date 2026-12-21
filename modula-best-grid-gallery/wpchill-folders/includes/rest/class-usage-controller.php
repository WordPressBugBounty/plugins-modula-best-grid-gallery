<?php
/**
 * REST: attachment usage counts and rows.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Usage\Usage_Service;

defined( 'ABSPATH' ) || exit;

/**
 * Class Usage_Controller
 */
final class Usage_Controller {

	/**
	 * @return void
	 */
	public static function register_routes() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		register_rest_route(
			WPCHILL_FOLDERS_REST_NAMESPACE,
			'/usage/(?P<attachment_id>\d+)',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'get_usage' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => array(
						'attachment_id' => array(
							'required'          => true,
							'type'              => 'integer',
							'sanitize_callback' => 'absint',
						),
					),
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
	 * @return mixed
	 */
	public static function get_usage( $request ) {
		$payload = Usage_Service::service()->payload( (int) $request->get_param( 'attachment_id' ) );
		if ( function_exists( 'rest_ensure_response' ) ) {
			return rest_ensure_response( $payload );
		}
		return $payload;
	}
}
