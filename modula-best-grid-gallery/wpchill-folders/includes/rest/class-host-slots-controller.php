<?php
/**
 * REST: host slots. Host sections (definitions, rows, the selected row,
 * add, remove, undo) and host notes (thumbnail, header), served through
 * the library's namespace so the client has one transport. Every route
 * checks the library capability first; the host callbacks get the current
 * user and check their own objects.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Hosts\Host_Slot_Registry;
use WPChill\Folders\Hosts\Host_Slot_Service;
use WPChill\Folders\Plugin;
use WPChill\Folders\Scopes\Folder_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * Class Host_Slots_Controller
 */
final class Host_Slots_Controller {

	const SECTION_ROUTE = '/host-sections/(?P<section>[a-z0-9_\-]+)';
	const ROW_ROUTE     = self::SECTION_ROUTE . '/rows/(?P<row>[A-Za-z0-9_\-]+)';

	/**
	 * @return void
	 */
	public static function register_routes() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		$object_ids = array(
			'object_ids' => array(
				'required' => true,
				'type'     => 'array',
				'items'    => array( 'type' => 'integer' ),
			),
		);

		// Host sections belong to a folder scope (`scope`, default media): read
		// with its view access, written (add, remove, undo) with its write access.
		$in_scope       = array( 'scope' => Folder_Scopes::arg() );
		$section_access = array( __CLASS__, 'can_view_section' );
		$section_writes = array( __CLASS__, 'can_write_section' );
		$library_access = array( Status_Controller::class, 'can_view_status' );

		$routes = array(
			'/host-sections'                => array( 'GET', 'get_sections', $in_scope, $section_access ),
			self::SECTION_ROUTE . '/rows'   => array(
				'GET',
				'get_rows',
				array_merge(
					$in_scope,
					array(
						'search' => array(
							'type'    => 'string',
							'default' => '',
						),
					)
				),
				$section_access,
			),
			self::ROW_ROUTE                 => array( 'GET', 'get_row', $in_scope, $section_access ),
			self::ROW_ROUTE . '/add'        => array( 'POST', 'add', array_merge( $in_scope, $object_ids ), $section_writes ),
			self::ROW_ROUTE . '/remove'     => array( 'POST', 'remove', array_merge( $in_scope, $object_ids ), $section_writes ),
			self::ROW_ROUTE . '/undo'       => array(
				'POST',
				'undo',
				array_merge(
					$in_scope,
					array(
						'token' => array(
							'required'          => true,
							'type'              => 'string',
							'validate_callback' => array( Host_Slot_Service::class, 'is_undo_token' ),
						),
					)
				),
				$section_writes,
			),
			'/host-notes/thumbnail'         => array( 'GET', 'get_thumbnail_notes', $object_ids, $library_access ),
			'/host-notes/header'            => array(
				'GET',
				'get_header_note',
				array(
					'folder_id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
				$library_access,
			),
		);

		foreach ( $routes as $route => $spec ) {
			register_rest_route(
				WPCHILL_FOLDERS_REST_NAMESPACE,
				$route,
				array(
					'methods'             => $spec[0],
					'callback'            => array( __CLASS__, $spec[1] ),
					'permission_callback' => $spec[3],
					'args'                => $spec[2],
				)
			);
		}
	}

	/**
	 * Read access to a scope's host sections: the library capability in the
	 * media scope, the scope's own view check in a host's; an unknown scope
	 * is refused.
	 *
	 * @param object|null $request REST request; without `scope`, media.
	 * @return true|\WP_Error
	 */
	public static function can_view_section( $request = null ) {
		return Folder_Scopes::can_view( $request );
	}

	/**
	 * Write access to a scope's host sections (add, remove, undo): the
	 * library capability in the media scope, the scope's own write check in
	 * a host's, so a scope that lets a user read its sections does not let
	 * them write through them. An unknown scope is refused.
	 *
	 * @param object|null $request REST request; without `scope`, media.
	 * @return true|\WP_Error
	 */
	public static function can_write_section( $request = null ) {
		return Folder_Scopes::can_manage( $request );
	}

	/**
	 * @param object|null $request REST request; without `scope`, media.
	 * @return array `{ sections }`: the scope's definitions, no rows.
	 */
	public static function get_sections( $request = null ) {
		return array( 'sections' => self::registry()->definitions( self::scope_of( $request ) ) );
	}

	/**
	 * The section's default list, or with `search` what its host finds.
	 *
	 * @param object $request REST request.
	 * @return array|\WP_Error
	 */
	public static function get_rows( $request ) {
		return self::service( self::scope_of( $request ) )->rows(
			(string) $request->get_param( 'section' ),
			self::current_user(),
			$request->get_param( 'search' )
		);
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_Error
	 */
	public static function get_row( $request ) {
		return self::service( self::scope_of( $request ) )->row(
			(string) $request->get_param( 'section' ),
			(string) $request->get_param( 'row' ),
			self::current_user()
		);
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_Error
	 */
	public static function add( $request ) {
		return self::operate( 'add', $request );
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_Error
	 */
	public static function remove( $request ) {
		return self::operate( 'remove', $request );
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_Error
	 */
	public static function undo( $request ) {
		return self::service( self::scope_of( $request ) )->undo(
			(string) $request->get_param( 'section' ),
			(string) $request->get_param( 'row' ),
			$request->get_param( 'token' ),
			self::current_user()
		);
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_Error
	 */
	public static function get_thumbnail_notes( $request ) {
		return self::service()->thumbnail_notes( $request->get_param( 'object_ids' ), self::current_user() );
	}

	/**
	 * @param object $request REST request.
	 * @return array|\WP_Error
	 */
	public static function get_header_note( $request ) {
		return self::service()->header_note( (int) $request->get_param( 'folder_id' ), self::current_user() );
	}

	/**
	 * @param string $scope Folder scope id whose sections it serves; default the media scope.
	 * @return Host_Slot_Service
	 */
	public static function service( $scope = Folder_Scope::MEDIA ) {
		return new Host_Slot_Service( self::registry(), $scope );
	}

	/**
	 * @param object|null $request REST request.
	 * @return string The scope it names; the media scope when it names none.
	 */
	private static function scope_of( $request ) {
		return Folder_Scopes::scope_id( null === $request ? '' : $request->get_param( 'scope' ) );
	}

	/**
	 * @return mixed The current WordPress user, or null outside WordPress.
	 */
	public static function current_user() {
		return function_exists( 'wp_get_current_user' ) ? wp_get_current_user() : null;
	}

	/**
	 * @param string $operation `add` or `remove`.
	 * @param object $request   REST request.
	 * @return array|\WP_Error
	 */
	private static function operate( $operation, $request ) {
		return self::service( self::scope_of( $request ) )->operate(
			$operation,
			(string) $request->get_param( 'section' ),
			(string) $request->get_param( 'row' ),
			$request->get_param( 'object_ids' ),
			self::current_user()
		);
	}

	/**
	 * @return Host_Slot_Registry
	 */
	private static function registry() {
		return Plugin::is_loaded() ? Plugin::instance()->host_slots() : new Host_Slot_Registry();
	}
}
