<?php
/**
 * The folder scopes a request knows: media, plus each host registration.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Scopes;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folder_Scope_Registry
 */
final class Folder_Scope_Registry {

	/** Longest scope id: the folders table's `scope varchar(64)` (Schema). */
	const ID_MAX_LENGTH = 64;

	/**
	 * Scopes by id; media first. A second registration of an id replaces the first in its place.
	 *
	 * @var array<string, Folder_Scope>
	 */
	private $scopes;

	/**
	 * Public projection, built once after each registration change.
	 *
	 * @var array[]|null
	 */
	private $definitions = null;

	/**
	 * Media is always known.
	 */
	public function __construct() {
		$this->scopes = array( Folder_Scope::MEDIA => Folder_Scope::media() );
	}

	/**
	 * @param array $scope {
	 *     @type string   $id           Scope id (`sanitize_key`); registering it again replaces it. Never `media`.
	 *     @type string   $heading      Tree heading ("Shelf folders").
	 *     @type string   $all_label    The All row ("All shelves").
	 *     @type array    $count_label  `singular` and `plural`: the noun for counts ("shelf", "shelves").
	 *     @type string   $empty_text   Optional text for an empty folder.
	 *     @type string   $unfiled_label Optional name of the row of objects in no folder ("Off the shelf");
	 *                                  without it the organizer names the row "Unfiled".
	 *     @type string   $no_folders_text Optional line the organizer shows under the scope's heading while the
	 *                                  scope has no folders ("Shelf folders sort your shelves.").
	 *     @type string[] $object_types Object types (`sanitize_key`) the scope holds. A type belongs to one scope,
	 *                                  so an object has at most one folder per scope. Never `attachment`.
	 *     @type callable $can_manage   `( $user )` → true when the user may manage the scope's folders and move objects.
	 *     @type callable $can_view     Optional `( $user )` → true when the user may read the tree, counts and ids.
	 *                                  Defaults to `can_manage`.
	 *     @type callable $can_move     `( int $object_id, string $object_type, $user )` → true when the user may move
	 *                                  that object. A move skips the objects it refuses.
	 *                                  Anything but `true` from a callback is a refusal.
	 * }
	 * @return bool True when registered.
	 */
	public function register( array $scope ) {
		$id = sanitize_key( isset( $scope['id'] ) ? (string) $scope['id'] : '' );
		// Longer than the folders table's scope column, the id could not be
		// stored with the scope's folders.
		if ( '' === $id || Folder_Scope::MEDIA === $id || strlen( $id ) > self::ID_MAX_LENGTH ) {
			return false;
		}

		$labels       = self::labels( $scope );
		$object_types = $this->object_types( $scope, $id );
		if ( null === $labels || null === $object_types || ! self::has_callbacks( $scope ) ) {
			return false;
		}

		$this->scopes[ $id ] = Folder_Scope::host(
			$id,
			$labels,
			$object_types,
			$scope['can_manage'],
			isset( $scope['can_view'] ) ? $scope['can_view'] : null,
			$scope['can_move']
		);
		$this->definitions   = null;

		return true;
	}

	/**
	 * @param string $id Scope id, exactly as registered (the REST arg is already `sanitize_key`ed).
	 * @return Folder_Scope|null
	 */
	public function get( $id ) {
		$id = (string) $id;
		return isset( $this->scopes[ $id ] ) ? $this->scopes[ $id ] : null;
	}

	/**
	 * Host scopes as the client may know them.
	 *
	 * @return array[]
	 */
	public function definitions() {
		if ( null !== $this->definitions ) {
			return $this->definitions;
		}

		$this->definitions = array();
		foreach ( $this->scopes as $scope ) {
			if ( ! $scope->is_media() ) {
				$this->definitions[] = $scope->definition();
			}
		}
		return $this->definitions;
	}

	/**
	 * @param array $scope Registration.
	 * @return array|null Labels, or null when a required one is missing.
	 */
	private static function labels( array $scope ) {
		$heading   = isset( $scope['heading'] ) ? trim( (string) $scope['heading'] ) : '';
		$all_label = isset( $scope['all_label'] ) ? trim( (string) $scope['all_label'] ) : '';
		$count     = isset( $scope['count_label'] ) && is_array( $scope['count_label'] ) ? $scope['count_label'] : array();
		$singular  = isset( $count['singular'] ) ? trim( (string) $count['singular'] ) : '';
		$plural    = isset( $count['plural'] ) ? trim( (string) $count['plural'] ) : '';
		if ( '' === $heading || '' === $all_label || '' === $singular || '' === $plural ) {
			return null;
		}

		return array(
			'heading'         => $heading,
			'all_label'       => $all_label,
			'count_label'     => array(
				'singular' => $singular,
				'plural'   => $plural,
			),
			'empty_text'      => isset( $scope['empty_text'] ) ? trim( (string) $scope['empty_text'] ) : '',
			'unfiled_label'   => isset( $scope['unfiled_label'] ) ? trim( (string) $scope['unfiled_label'] ) : '',
			'no_folders_text' => isset( $scope['no_folders_text'] ) ? trim( (string) $scope['no_folders_text'] ) : '',
		);
	}

	/**
	 * @param array  $scope Registration.
	 * @param string $id    The scope being registered (its own types may be re-registered).
	 * @return string[]|null Types, or null when none is given or one belongs to another scope.
	 */
	private function object_types( array $scope, $id ) {
		$given = isset( $scope['object_types'] ) && is_array( $scope['object_types'] ) ? $scope['object_types'] : array();
		$types = array();
		foreach ( $given as $type ) {
			$type = sanitize_key( (string) $type );
			if ( '' === $type || $this->held_elsewhere( $type, $id ) ) {
				return null;
			}
			$types[ $type ] = $type;
		}
		return array() === $types ? null : array_values( $types );
	}

	/**
	 * @param string $object_type Object type.
	 * @param string $id          Scope being registered.
	 * @return bool
	 */
	private function held_elsewhere( $object_type, $id ) {
		foreach ( $this->scopes as $scope_id => $scope ) {
			if ( $scope_id !== $id && $scope->holds( $object_type ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * @param array $scope Registration.
	 * @return bool
	 */
	private static function has_callbacks( array $scope ) {
		foreach ( array( 'can_manage', 'can_move' ) as $name ) {
			if ( ! isset( $scope[ $name ] ) || ! is_callable( $scope[ $name ] ) ) {
				return false;
			}
		}
		return ! isset( $scope['can_view'] ) || is_callable( $scope['can_view'] );
	}
}
