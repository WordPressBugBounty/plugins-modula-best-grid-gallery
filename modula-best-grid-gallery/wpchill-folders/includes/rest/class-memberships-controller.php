<?php
/**
 * REST: assign/move/unassign object membership.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Memberships\Folder_Move_Service;
use WPChill\Folders\Memberships\Membership_Service;
use WPChill\Folders\Memberships\Move_Undo_Store;
use WPChill\Folders\Memberships\Wpdb_Membership_Repository;
use WPChill\Folders\Plugin;
use WPChill\Folders\Scopes\Folder_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * Class Memberships_Controller
 */
final class Memberships_Controller {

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

		$namespace   = WPCHILL_FOLDERS_REST_NAMESPACE;
		$can_manage  = array( Folder_Scopes::class, 'can_manage' );
		$object_type = array(
			// No default: a request without one means the scope's type (attachment for media).
			'required'          => false,
			'type'              => 'string',
			'sanitize_callback' => 'sanitize_key',
		);
		$args        = array(
			'scope'       => Folder_Scopes::arg(),
			'folder_id'   => array(
				'required'          => true,
				'type'              => 'integer',
				'sanitize_callback' => 'absint',
			),
			'object_id'   => array(
				'required'          => true,
				'type'              => 'integer',
				'sanitize_callback' => 'absint',
			),
			'object_type' => $object_type,
		);

		$unassign_args = array(
			'scope'       => Folder_Scopes::arg(),
			'object_id'   => array(
				'required'          => true,
				'type'              => 'integer',
				'sanitize_callback' => 'absint',
			),
			'object_type' => $object_type,
		);

		register_rest_route(
			$namespace,
			'/memberships',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'assign_membership' ),
					'permission_callback' => $can_manage,
					'args'                => $args,
				),
				array(
					'methods'             => 'PUT',
					'callback'            => array( __CLASS__, 'assign_membership' ),
					'permission_callback' => $can_manage,
					'args'                => $args,
				),
				array(
					'methods'             => 'DELETE',
					'callback'            => array( __CLASS__, 'unassign_membership' ),
					'permission_callback' => $can_manage,
					'args'                => $unassign_args,
				),
			)
		);

		register_rest_route(
			$namespace,
			'/memberships/move',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'move_objects' ),
				'permission_callback' => $can_manage,
				'args'                => array(
					'scope'       => Folder_Scopes::arg(),
					'object_ids'  => array(
						'required' => true,
						'type'     => 'array',
						'items'    => array( 'type' => 'integer' ),
					),
					'folder_id'   => array(
						// 0 moves the objects to Unfiled.
						'required' => true,
						'type'     => 'integer',
						'minimum'  => 0,
					),
					'object_type' => $object_type,
				),
			)
		);

		register_rest_route(
			$namespace,
			'/memberships/undo',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'undo_move' ),
				'permission_callback' => $can_manage,
				'args'                => array(
					'scope' => Folder_Scopes::arg(),
					'token' => array(
						'required' => true,
						'type'     => 'string',
					),
				),
			)
		);
	}

	/**
	 * @return Membership_Service
	 */
	public static function service() {
		if ( null === self::$service ) {
			self::$service = new Membership_Service(
				new Wpdb_Membership_Repository(),
				Folders_Controller::folder_repository(),
				Folder_Scopes::providers()
			);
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
	 * @return array|\WP_Error|\WP_REST_Response
	 */
	public static function assign_membership( $request ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}

		$folder_id   = (int) $request->get_param( 'folder_id' );
		$object_id   = (int) $request->get_param( 'object_id' );
		$object_type = Folder_Scopes::object_type( $request, $scope );

		$forbidden = self::object_forbidden( $scope, $object_id, $object_type );
		if ( null !== $forbidden ) {
			return $forbidden;
		}

		// Filing into a storage folder offloads the file (or marks it waiting): the service's entry
		// policy does it for every entry point, this one included.
		$result = self::scoped_service( $scope )->assign(
			array(
				'folder_id'   => $folder_id,
				'object_id'   => $object_id,
				'object_type' => $object_type,
			)
		);

		if ( self::is_service_error( $result ) ) {
			return $result;
		}

		if ( function_exists( 'rest_ensure_response' ) ) {
			return rest_ensure_response( $result );
		}

		return $result;
	}

	/**
	 * Whether filing media sets off storage work: a host supplies storage, on a WordPress database.
	 * In-memory library consumers (the CLI suites) have none, as Mutation_Lock assumes too. A host
	 * asks it: keep the name.
	 *
	 * @return bool
	 */
	public static function storage_enabled() {
		return isset( $GLOBALS['wpdb'] ) && Plugin::storage_supplied();
	}

	/**
	 * Clear membership (Uncategorized).
	 *
	 * @param object $request REST request or test stub with get_param().
	 * @return array|\WP_Error|\WP_REST_Response
	 */
	public static function unassign_membership( $request ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}

		$object_id   = (int) $request->get_param( 'object_id' );
		$object_type = Folder_Scopes::object_type( $request, $scope );

		$forbidden = self::object_forbidden( $scope, $object_id, $object_type );
		if ( null !== $forbidden ) {
			return $forbidden;
		}

		$result = self::scoped_service( $scope )->unassign(
			array(
				'object_id'   => $object_id,
				'object_type' => $object_type,
			)
		);

		if ( self::is_service_error( $result ) ) {
			return $result;
		}

		if ( function_exists( 'rest_ensure_response' ) ) {
			return rest_ensure_response( $result );
		}

		return $result;
	}

	/**
	 * Move many objects of a host scope into one of its folders or to Unfiled.
	 *
	 * @param object $request REST request or test stub with get_param().
	 * @return array|\WP_Error|\WP_REST_Response `{ moved, skipped, folder_id, undo }`.
	 */
	public static function move_objects( $request ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}

		$object_ids = $request->get_param( 'object_ids' );
		$result     = self::mover( $scope )->move(
			is_array( $object_ids ) ? $object_ids : array(),
			(int) $request->get_param( 'folder_id' ),
			Folder_Scopes::object_type( $request, $scope ),
			wp_get_current_user()
		);
		return self::respond( $result );
	}

	/**
	 * Undo a move by the token it returned.
	 *
	 * @param object $request REST request or test stub with get_param().
	 * @return array|\WP_Error|\WP_REST_Response `{ restored, skipped }`.
	 */
	public static function undo_move( $request ) {
		$scope = Folder_Scopes::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}

		return self::respond( self::mover( $scope )->undo( $request->get_param( 'token' ), wp_get_current_user() ) );
	}

	/**
	 * @param Folder_Scope $scope Folder scope.
	 * @return Membership_Service
	 */
	private static function scoped_service( Folder_Scope $scope ) {
		return self::service()->for_scope( $scope, Folder_Scopes::providers() );
	}

	/**
	 * @param Folder_Scope $scope Folder scope.
	 * @return Folder_Move_Service
	 */
	private static function mover( Folder_Scope $scope ) {
		return self::scoped_service( $scope )->mover( new Move_Undo_Store() );
	}

	/**
	 * A host scope asks the host about each object it files or unfiles. Media
	 * keeps the library capability the route already checked.
	 *
	 * @param Folder_Scope $scope       Folder scope.
	 * @param int          $object_id   Object id.
	 * @param string       $object_type Object type.
	 * @return \WP_Error|null
	 */
	private static function object_forbidden( Folder_Scope $scope, $object_id, $object_type ) {
		if ( $scope->is_media() || $scope->user_can_move( $object_id, $object_type, wp_get_current_user() ) ) {
			return null;
		}
		return new \WP_Error(
			'wpchill_folders_object_forbidden',
			__( 'Sorry, you are not allowed to move this item.', 'modula-best-grid-gallery' ),
			array( 'status' => 403 )
		);
	}

	/**
	 * @param mixed $result Service result or error.
	 * @return mixed
	 */
	private static function respond( $result ) {
		if ( self::is_service_error( $result ) || ! function_exists( 'rest_ensure_response' ) ) {
			return $result;
		}
		return rest_ensure_response( $result );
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
