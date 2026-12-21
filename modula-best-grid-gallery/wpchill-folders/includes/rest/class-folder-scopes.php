<?php
/**
 * REST boundary for folder scopes: the `scope` arg, its resolution and its
 * access. A request without a scope means media; an unknown scope is an
 * error, never media.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Objects\Object_Provider_Registry;
use WPChill\Folders\Plugin;
use WPChill\Folders\Scopes\Folder_Scope;
use WPChill\Folders\Scopes\Folder_Scope_Registry;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folder_Scopes
 */
final class Folder_Scopes {

	/**
	 * Registries for CLI harnesses that never call wpchill_folders_init():
	 * media and the attachment provider only.
	 *
	 * @var array{scopes:Folder_Scope_Registry,providers:Object_Provider_Registry}|null
	 */
	private static $unbooted = null;

	/**
	 * REST arg schema for `scope`.
	 *
	 * @return array
	 */
	public static function arg() {
		return array(
			'required'          => false,
			'type'              => 'string',
			'sanitize_callback' => 'sanitize_key',
		);
	}

	/**
	 * @return Folder_Scope_Registry
	 */
	public static function registry() {
		return Plugin::is_loaded() ? Plugin::instance()->folder_scopes() : self::unbooted()['scopes'];
	}

	/**
	 * Object providers by type; as a provider, it answers through the provider of each type.
	 *
	 * @return Object_Provider_Registry
	 */
	public static function providers() {
		return Plugin::is_loaded() ? Plugin::instance()->object_providers() : self::unbooted()['providers'];
	}

	/**
	 * The scope id a raw `scope` names: exactly as given (registration and
	 * the REST arg `sanitize_key` it), the media scope when none is given.
	 * The one rule for a missing scope, used by every lookup.
	 *
	 * @param mixed $raw Scope id, or null / '' for none.
	 * @return string
	 */
	public static function scope_id( $raw ) {
		return is_string( $raw ) && '' !== $raw ? $raw : Folder_Scope::MEDIA;
	}

	/**
	 * @param object|null $request REST request or test stub with get_param(); null means media.
	 * @return Folder_Scope|\WP_Error
	 */
	public static function resolve( $request ) {
		$id    = self::scope_id( null === $request ? null : $request->get_param( 'scope' ) );
		$scope = self::registry()->get( $id );
		if ( null === $scope ) {
			return new \WP_Error(
				'wpchill_folders_unknown_scope',
				__( 'This folder scope does not exist.', 'modula-best-grid-gallery' ),
				array( 'status' => 400 )
			);
		}
		return $scope;
	}

	/**
	 * Read access: the tree, counts and ids.
	 *
	 * @param object|null $request REST request.
	 * @return true|\WP_Error
	 */
	public static function can_view( $request ) {
		$scope = self::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}
		if ( $scope->is_media() ) {
			return Status_Controller::can_view_status();
		}
		return $scope->user_can_view( wp_get_current_user() ) ? true : self::forbidden();
	}

	/**
	 * Write access: folders and memberships. Moves also ask each object of
	 * the scope's move callback.
	 *
	 * @param object|null $request REST request.
	 * @return true|\WP_Error
	 */
	public static function can_manage( $request ) {
		$scope = self::resolve( $request );
		if ( ! ( $scope instanceof Folder_Scope ) ) {
			return $scope;
		}
		if ( $scope->is_media() ) {
			return Status_Controller::can_view_status();
		}
		return $scope->user_can_manage( wp_get_current_user() ) ? true : self::forbidden();
	}

	/**
	 * The object type a request names, or the scope's when it names none.
	 *
	 * @param object       $request REST request.
	 * @param Folder_Scope $scope   Resolved scope.
	 * @return string
	 */
	public static function object_type( $request, Folder_Scope $scope ) {
		$object_type = $request->get_param( 'object_type' );
		return null === $object_type || '' === $object_type ? $scope->default_object_type() : (string) $object_type;
	}

	/**
	 * @return \WP_Error
	 */
	private static function forbidden() {
		return new \WP_Error(
			'wpchill_folders_forbidden',
			__( 'Sorry, you are not allowed to do that with these folders.', 'modula-best-grid-gallery' ),
			array( 'status' => 403 )
		);
	}

	/**
	 * @return array{scopes:Folder_Scope_Registry,providers:Object_Provider_Registry}
	 */
	private static function unbooted() {
		if ( null === self::$unbooted ) {
			self::$unbooted = array(
				'scopes'    => new Folder_Scope_Registry(),
				'providers' => new Object_Provider_Registry(),
			);
		}
		return self::$unbooted;
	}
}
