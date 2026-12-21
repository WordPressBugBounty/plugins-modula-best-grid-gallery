<?php
/**
 * REST: media folder collection (flat CRUD).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Folders\Folder_Delete_Undo;
use WPChill\Folders\Folders\Folder_Service;
use WPChill\Folders\Folders\Folder_Repository;
use WPChill\Folders\Folders\Wpdb_Folder_Repository;
use WPChill\Folders\Memberships\Membership_Service;
use WPChill\Folders\Memberships\Wpdb_Membership_Repository;
use WPChill\Folders\Plugin;
use WPChill\Folders\Scopes\Folder_Scope;
use WPChill\Folders\Storage\Storage_Records;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folders_Controller
 */
final class Folders_Controller {

	/**
	 * @var Folder_Service|null
	 */
	private static $service = null;

	/**
	 * The `transfer_state` slot's service the cached folder service was built with: a host that fills
	 * the slot later (ADR 0062 part 6) gets a service that sees it.
	 *
	 * @var object|null
	 */
	private static $service_transfer_state = null;

	/**
	 * @var Membership_Service|null
	 */
	private static $membership_service = null;

	/**
	 * @var Folder_Repository|null
	 */
	private static $folder_repository = null;

	/**
	 * @return Folder_Repository
	 */
	public static function folder_repository() {
		if ( null === self::$folder_repository ) {
			self::$folder_repository = new Wpdb_Folder_Repository();
		}
		return self::$folder_repository;
	}

	/**
	 * @return void
	 */
	public static function register_routes() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		$namespace  = WPCHILL_FOLDERS_REST_NAMESPACE;
		$scope_only = array( 'scope' => Folder_Scopes::arg() );
		$can_view   = array( Folder_Scopes::class, 'can_view' );
		$can_manage = array( Folder_Scopes::class, 'can_manage' );

		register_rest_route(
			$namespace,
			'/folders',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'list_folders' ),
					'permission_callback' => $can_view,
					'args'                => $scope_only,
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'create_folder' ),
					'permission_callback' => $can_manage,
					'args'                => array(
						'scope'         => Folder_Scopes::arg(),
						'name'          => array(
							'required'          => true,
							'type'              => 'string',
							'sanitize_callback' => 'sanitize_text_field',
						),
						'parent_id'     => array(
							'required' => false,
							'type'     => 'integer',
						),
						'menu_order'    => array(
							'required' => false,
							'type'     => 'integer',
						),
						'connection_id' => array(
							'required'          => false,
							'type'              => 'string',
							'sanitize_callback' => 'sanitize_text_field',
						),
						'remote_prefix' => array(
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
			'/folders/tree',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'list_folder_tree' ),
					'permission_callback' => $can_view,
					'args'                => $scope_only,
				),
			)
		);

		// Undo of a media folder delete: media only, so no `scope`.
		register_rest_route(
			$namespace,
			'/folders/restore',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'restore_folder' ),
					'permission_callback' => $can_manage,
					'args'                => array(
						'token' => array(
							'required' => true,
							'type'     => 'string',
						),
					),
				),
			)
		);

		register_rest_route(
			$namespace,
			'/folders/(?P<id>\d+)',
			array(
				array(
					'methods'             => 'PATCH',
					'callback'            => array( __CLASS__, 'update_folder' ),
					'permission_callback' => $can_manage,
					'args'                => array(
						'scope'      => Folder_Scopes::arg(),
						'name'       => array(
							'required'          => false,
							'type'              => 'string',
							'sanitize_callback' => 'sanitize_text_field',
						),
						'parent_id'  => array(
							'required' => false,
							'type'     => 'integer',
						),
						'menu_order' => array(
							'required' => false,
							'type'     => 'integer',
						),
					),
				),
				array(
					'methods'             => 'DELETE',
					'callback'            => array( __CLASS__, 'delete_folder' ),
					'permission_callback' => $can_manage,
					'args'                => $scope_only,
				),
			)
		);
	}

	/**
	 * @return Folder_Service
	 */
	public static function service() {
		$transfer_state = Plugin::service( 'transfer_state' );
		if ( null === self::$service || self::$service_transfer_state !== $transfer_state ) {
			// Which connections exist comes from the kept reader, which holds no credential; whether a
			// residence may be asked for at all is the route's decision (Plugin::storage_supplied()).
			self::$service                = new Folder_Service(
				self::folder_repository(),
				new Wpdb_Membership_Repository(),
				Storage_Records::connection_locations(),
				$transfer_state
			);
			self::$service_transfer_state = $transfer_state;
		}
		return self::$service;
	}

	/**
	 * @param Folder_Service $service Service override (tests), kept until the transfer state slot changes.
	 * @return void
	 */
	public static function set_service( Folder_Service $service ) {
		self::$service                = $service;
		self::$service_transfer_state = Plugin::service( 'transfer_state' );
	}

	/**
	 * @return Membership_Service
	 */
	public static function membership_service() {
		if ( null === self::$membership_service ) {
			$service = new Membership_Service(
				new Wpdb_Membership_Repository(),
				self::folder_repository(),
				Folder_Scopes::providers()
			);
			$service->set_favorites( Favorites_Controller::service()->repository() );
			self::$membership_service = $service;
		}
		return self::$membership_service;
	}

	/**
	 * @param Membership_Service $service Service override (tests).
	 * @return void
	 */
	public static function set_membership_service( Membership_Service $service ) {
		self::$membership_service = $service;
	}

	/**
	 * @param object|null $request REST request; without `scope`, media.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function list_folders( $request = null ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}
		return rest_ensure_response( self::service()->for_scope( $scope )->list_flat() );
	}

	/**
	 * @param object|null $request REST request; without `scope`, media.
	 * @return \WP_REST_Response|\WP_Error|array{tree:array[],all_count:int,uncategorized_count:int}
	 */
	public static function list_folder_tree( $request = null ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}
		$members = self::membership_service()->for_scope( $scope, Folder_Scopes::providers() );
		$payload = $members->tree_payload( self::service()->for_scope( $scope )->list_tree() );
		if ( function_exists( 'rest_ensure_response' ) ) {
			return rest_ensure_response( $payload );
		}
		return $payload;
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function create_folder( $request ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}
		// A host scope refuses any residence itself (local only), whatever storage is supplied.
		$storage_disabled = $scope->is_media() && ! Plugin::storage_supplied();

		$input = array(
			'name' => $request->get_param( 'name' ),
		);
		if ( null !== $request->get_param( 'parent_id' ) ) {
			$input['parent_id'] = $request->get_param( 'parent_id' );
		}
		if ( null !== $request->get_param( 'menu_order' ) ) {
			$input['menu_order'] = $request->get_param( 'menu_order' );
		}
		$connection_id = $request->get_param( 'connection_id' );
		if ( null !== $connection_id && '' !== trim( (string) $connection_id ) ) {
			if ( $storage_disabled ) {
				$message = function_exists( '__' )
					? __( 'Storage is not enabled.', 'modula-best-grid-gallery' )
					: 'Storage is not enabled.';
				return new \WP_Error(
					'wpchill_folders_storage_disabled',
					$message,
					array( 'status' => 404 )
				);
			}
			$input['connection_id'] = $connection_id;
		}
		$remote_prefix = $request->get_param( 'remote_prefix' );
		if ( null !== $remote_prefix && '' !== trim( (string) $remote_prefix ) ) {
			if ( $storage_disabled ) {
				$message = function_exists( '__' )
					? __( 'Storage is not enabled.', 'modula-best-grid-gallery' )
					: 'Storage is not enabled.';
				return new \WP_Error(
					'wpchill_folders_storage_disabled',
					$message,
					array( 'status' => 404 )
				);
			}
			$input['remote_prefix'] = $remote_prefix;
		}

		$result = self::service()->for_scope( $scope )->create( $input );
		if ( self::is_service_error( $result ) ) {
			return $result;
		}
		return rest_ensure_response( $result );
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function update_folder( $request ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}

		$input = array();
		if ( null !== $request->get_param( 'name' ) ) {
			$input['name'] = $request->get_param( 'name' );
		}
		if ( $request->has_param( 'parent_id' ) ) {
			$input['parent_id'] = $request->get_param( 'parent_id' );
		}
		if ( $request->has_param( 'menu_order' ) ) {
			$input['menu_order'] = $request->get_param( 'menu_order' );
		}

		if ( empty( $input ) ) {
			return new \WP_Error(
				'wpchill_folders_empty_update',
				'Provide at least one of name, parent_id, or menu_order.',
				array( 'status' => 400 )
			);
		}

		$result = self::service()->for_scope( $scope )->update( (int) $request['id'], $input );
		if ( self::is_service_error( $result ) ) {
			return $result;
		}
		return rest_ensure_response( $result );
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function delete_folder( $request ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}

		$id      = (int) $request['id'];
		$service = self::service()->for_scope( $scope );
		// A host scope's folder gets no Undo. The snapshot is read before the delete writes.
		$undo     = $scope->is_media() ? self::delete_undo() : null;
		$snapshot = null === $undo ? null : $undo->capture( $service->subtree_ids( $id ) );

		// No user given: a host scope asks about the current user; media asks nothing more.
		$result = $service->delete( $id );
		if ( self::is_service_error( $result ) ) {
			return $result;
		}
		return rest_ensure_response(
			array(
				'deleted' => true,
				'id'      => $id,
				// Null when no Undo is offered (storage folder, host scope, too many files, not stored).
				'undo'    => null === $snapshot ? null : $undo->remember( $snapshot, wp_get_current_user() ),
			)
		);
	}

	/**
	 * Undo of a media folder delete, by the token the delete returned.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error See Folder_Delete_Undo::restore().
	 */
	public static function restore_folder( $request ) {
		$result = self::delete_undo()->restore( $request->get_param( 'token' ), wp_get_current_user() );
		if ( self::is_service_error( $result ) ) {
			return $result;
		}
		return rest_ensure_response( $result );
	}

	/**
	 * @return Folder_Delete_Undo
	 */
	private static function delete_undo() {
		return new Folder_Delete_Undo(
			self::folder_repository(),
			new Wpdb_Membership_Repository(),
			Folder_Scopes::providers(),
			Plugin::service( 'transfer_state' )
		);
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
}
