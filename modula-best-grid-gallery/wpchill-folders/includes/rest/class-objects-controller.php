<?php
/**
 * REST: list foldable objects by folder filter.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Favorites\Wpdb_Favorite_Repository;
use WPChill\Folders\Memberships\Membership_Service;
use WPChill\Folders\Memberships\Wpdb_Membership_Repository;
use WPChill\Folders\Objects\Upload_Date_Order;
use WPChill\Folders\Scopes\Folder_Scope;
use WPChill\Folders\Usage\Usage_Service;

defined( 'ABSPATH' ) || exit;

/**
 * Class Objects_Controller
 */
final class Objects_Controller {

	/**
	 * @var Membership_Service|null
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

		register_rest_route(
			$namespace,
			'/objects',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'list_objects' ),
				'permission_callback' => array( Folder_Scopes::class, 'can_view' ),
				'args'                => array(
					'scope'       => Folder_Scopes::arg(),
					'folder'      => array(
						'required'          => true,
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'object_type' => array(
						// No default: a request without one means the scope's type (attachment for media).
						'required'          => false,
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_key',
					),
					'page'        => array(
						'required'          => false,
						'type'              => 'integer',
						'default'           => 0,
						'sanitize_callback' => 'absint',
					),
					'per_page'    => array(
						'required'          => false,
						'type'              => 'integer',
						'default'           => 40,
						'sanitize_callback' => 'absint',
					),
					'enrich'      => array(
						'required'          => false,
						'type'              => 'boolean',
						'default'           => false,
						'sanitize_callback' => 'rest_sanitize_boolean',
					),
					'orderby'     => self::orderby_arg(),
				),
			)
		);
	}

	/**
	 * @return Membership_Service
	 */
	public static function service() {
		if ( null === self::$service ) {
			$service = new Membership_Service(
				new Wpdb_Membership_Repository(),
				Folders_Controller::folder_repository(),
				Folder_Scopes::providers()
			);
			$service->set_favorites( Favorites_Controller::service()->repository() );
			self::$service = $service;
		}
		return self::$service;
	}

	/**
	 * @param Membership_Service $service Service override (tests).
	 * @return void
	 */
	public static function set_service( Membership_Service $service ) {
		self::$service = $service;
	}

	/**
	 * @param object $request REST request or test stub with get_param().
	 * @return array|\WP_REST_Response|\WP_Error
	 */
	public static function list_objects( $request ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}

		$page     = (int) $request->get_param( 'page' );
		$per_page = (int) $request->get_param( 'per_page' );
		$enrich   = (bool) $request->get_param( 'enrich' );

		$payload = self::service()->for_scope( $scope, Folder_Scopes::providers() )->list_payload(
			$request->get_param( 'folder' ),
			Folder_Scopes::object_type( $request, $scope ),
			$page,
			$per_page,
			self::requested_order( $request )
		);
		if ( self::is_service_error( $payload ) ) {
			return $payload;
		}

		if ( $enrich && isset( $payload['objects'] ) && is_array( $payload['objects'] ) ) {
			$payload['objects'] = self::enrich_objects( $payload['objects'] );
		}

		if ( function_exists( 'rest_ensure_response' ) ) {
			return rest_ensure_response( $payload );
		}

		return $payload;
	}

	/**
	 * @param mixed $result Service result.
	 * @return bool
	 */
	private static function is_service_error( $result ) {
		if ( function_exists( 'is_wp_error' ) && \is_wp_error( $result ) ) {
			return true;
		}
		return is_array( $result ) && isset( $result['code'], $result['message'] );
	}

	/**
	 * The reorder a listing request asks for: `orderby=date` is newest upload
	 * first (the Folders workspace); anything else keeps the id order.
	 *
	 * @param object $request REST request or test stub with get_param().
	 * @return callable|null rows => rows, or null for the id order.
	 */
	public static function requested_order( $request ) {
		if ( 'date' !== $request->get_param( 'orderby' ) ) {
			return null;
		}
		return array( Upload_Date_Order::class, 'newest_first' );
	}

	/**
	 * REST arg schema for `orderby`, shared by the workspace's listing routes.
	 *
	 * @return array
	 */
	public static function orderby_arg() {
		return array(
			'required'          => false,
			'type'              => 'string',
			'enum'              => array( 'id', 'date' ),
			'default'           => 'id',
			'sanitize_callback' => 'sanitize_key',
		);
	}

	/**
	 * Display fields for workspace cards (title, thumb, mime).
	 *
	 * @param array[] $objects Object rows.
	 * @return array[]
	 */
	public static function with_display_fields( array $objects ) {
		return self::enrich_objects( $objects );
	}

	/**
	 * Add display fields for Folders workspace cards (title, thumb, mime).
	 *
	 * @param array[] $objects Object rows.
	 * @return array[]
	 */
	private static function enrich_objects( array $objects ) {
		$out = array();
		foreach ( $objects as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$object_id   = isset( $row['object_id'] ) ? (int) $row['object_id'] : 0;
			$object_type = isset( $row['object_type'] ) ? (string) $row['object_type'] : 'attachment';
			if ( 'attachment' !== $object_type || $object_id <= 0 ) {
				$out[] = $row;
				continue;
			}

			$title = '';
			$mime  = '';
			$thumb = '';
			$url   = '';

			if ( function_exists( 'get_the_title' ) ) {
				$title = (string) get_the_title( $object_id );
			}
			if ( function_exists( 'get_post_mime_type' ) ) {
				$mime = (string) get_post_mime_type( $object_id );
			}
			if ( function_exists( 'wp_get_attachment_image_url' ) ) {
				$thumb = (string) wp_get_attachment_image_url( $object_id, 'medium' );
				if ( '' === $thumb ) {
					$thumb = (string) wp_get_attachment_image_url( $object_id, 'thumbnail' );
				}
			}
			if ( function_exists( 'wp_get_attachment_url' ) ) {
				$url = (string) wp_get_attachment_url( $object_id );
			}

			$row['title']         = $title;
			$row['mime_type']     = $mime;
			$row['thumbnail_url'] = self::thumbnail_url( $thumb, $url, $mime );
			$row['url']           = $url;
			$row['usage_count']   = Usage_Service::service()->count( $object_id );
			// Rename, replace and duplicate refuse it; the file menu says so (ticket 15).
			$row['on_storage'] = File_Ops_Controller::is_on_storage( $object_id );
			$out[]             = $row;
		}
		return $out;
	}

	/**
	 * The card's image: a generated size, else the file itself when it is an image.
	 * A video or document with no preview gets '' so the workspace draws its file
	 * icon instead of an <img> pointing at an mp4 or PDF. For a file on storage the
	 * URL rewriter answers the size lookup with the file's own URL, so a non-image's
	 * "size" that is its own file is no preview either.
	 *
	 * @param string $thumb Generated size URL, or ''.
	 * @param string $url   The attachment file's URL.
	 * @param string $mime  The attachment's MIME type.
	 * @return string Image URL, or ''.
	 */
	private static function thumbnail_url( $thumb, $url, $mime ) {
		if ( 0 === strpos( $mime, 'image/' ) ) {
			return '' !== $thumb ? $thumb : $url;
		}
		return $thumb !== $url ? $thumb : '';
	}
}
