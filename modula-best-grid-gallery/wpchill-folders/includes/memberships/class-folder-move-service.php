<?php
/**
 * Moves of many objects into a scope's folder or to Unfiled, with Undo.
 * Each object of a host scope is asked of the scope's move callback; media
 * files move under the route's library capability. Refused objects and
 * objects the provider no longer reports are skipped, never an error. Media
 * files moved or put back are handed to the entry policy (the storage
 * offload, offload-audit ticket 15).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Memberships;

use WPChill\Folders\Folders\Folder_Repository;
use WPChill\Folders\Objects\Foldable_Object_Provider;
use WPChill\Folders\Scopes\Folder_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folder_Move_Service
 */
final class Folder_Move_Service {

	// The host-slot bound on ids per request.
	const MAX_OBJECTS = 200;

	/**
	 * @var Membership_Repository
	 */
	private $memberships;

	/**
	 * @var Folder_Repository
	 */
	private $folders;

	/**
	 * @var Foldable_Object_Provider
	 */
	private $objects;

	/**
	 * @var Folder_Scope
	 */
	private $scope;

	/**
	 * @var Move_Undo_Store
	 */
	private $undo_store;

	/**
	 * @var Folder_Entry_Policy|null
	 */
	private $entry_policy;

	/**
	 * @param Membership_Repository    $memberships  Membership store.
	 * @param Folder_Repository        $folders      The scope's folders.
	 * @param Foldable_Object_Provider $objects      Provider for the scope's object types.
	 * @param Folder_Scope             $scope        Folder scope.
	 * @param Move_Undo_Store          $undo_store   Undo records.
	 * @param Folder_Entry_Policy|null $entry_policy What filing sets off (media: the storage offload).
	 */
	public function __construct(
		Membership_Repository $memberships,
		Folder_Repository $folders,
		Foldable_Object_Provider $objects,
		Folder_Scope $scope,
		Move_Undo_Store $undo_store,
		?Folder_Entry_Policy $entry_policy = null
	) {
		$this->memberships  = $memberships;
		$this->folders      = $folders;
		$this->objects      = $objects;
		$this->scope        = $scope;
		$this->undo_store   = $undo_store;
		$this->entry_policy = $entry_policy;
	}

	/**
	 * @param int[]  $object_ids  1–200 positive ids; repeats are moved once.
	 * @param int    $folder_id   Destination folder of the scope, or 0 for Unfiled.
	 * @param string $object_type Object type the scope holds.
	 * @param mixed  $user        Current user, passed to the scope's move callback.
	 * @return array{moved:int[],skipped:int[],folder_id:int|null,undo:string|null,storage?:array}|\WP_Error|array{code:string,message:string}
	 *         `storage`: what the entry policy did with the moved files (media scope only).
	 */
	public function move( array $object_ids, $folder_id, $object_type, $user ) {
		$invalid = $this->invalid_request( $object_type );
		if ( null !== $invalid ) {
			return $invalid;
		}

		$ids = self::normalize_ids( $object_ids );
		if ( null === $ids ) {
			return $this->error( 'wpchill_folders_invalid_objects', __( 'Send 1 to 200 positive object ids.', 'modula-best-grid-gallery' ) );
		}

		$target = (int) $folder_id > 0 ? (int) $folder_id : null;
		if ( null !== $target && null === $this->folders->find( $target ) ) {
			return $this->error( 'wpchill_folders_not_found', __( 'Folder not found.', 'modula-best-grid-gallery' ), 404 );
		}

		$existing = $this->existing_ids( $ids, $object_type );
		$current  = $this->current_folders( $ids, $object_type );
		$moved    = array();
		$skipped  = array();
		$previous = array();
		foreach ( $ids as $object_id ) {
			if ( ! isset( $existing[ $object_id ] ) || ! $this->may_move( $object_id, $object_type, $user ) ) {
				$skipped[] = $object_id;
				continue;
			}
			if ( ! $this->file( $object_id, $object_type, $target ) ) {
				$skipped[] = $object_id;
				continue;
			}
			$previous[ $object_id ] = $current[ $object_id ];
			$moved[]                = $object_id;
		}

		$result = array(
			'moved'     => $moved,
			'skipped'   => $skipped,
			'folder_id' => $target,
			'undo'      => array() === $moved ? null : $this->undo_store->save(
				array(
					'scope'       => $this->scope->id(),
					'user_id'     => self::user_id( $user ),
					'object_type' => (string) $object_type,
					'folder_id'   => $target,
					'previous'    => $previous,
				)
			),
		);
		return $this->with_entry( $result, array( (string) $target => $moved ), $object_type );
	}

	/**
	 * Put each moved object back where it was. An object moved again since,
	 * one the provider no longer reports, or one the user may no longer move,
	 * is skipped. A token works once.
	 *
	 * @param mixed $token The `undo` a move returned, sent back by the browser.
	 * @param mixed $user  Current user; must be the user who moved.
	 * @return array{restored:int[],skipped:int[]}|\WP_Error|array{code:string,message:string}
	 */
	public function undo( $token, $user ) {
		if ( ! Move_Undo_Store::is_token( $token ) ) {
			return $this->error( 'wpchill_folders_undo_invalid', __( 'This Undo is not valid.', 'modula-best-grid-gallery' ) );
		}

		$record = $this->undo_store->find( $token );
		if ( null === $record ) {
			return $this->error( 'wpchill_folders_undo_expired', __( 'This change can no longer be undone.', 'modula-best-grid-gallery' ), 404 );
		}
		if ( $this->scope->id() !== $record['scope'] || self::user_id( $user ) !== (int) $record['user_id'] ) {
			return $this->error( 'wpchill_folders_undo_forbidden', __( 'Sorry, you are not allowed to undo this change.', 'modula-best-grid-gallery' ), 403 );
		}
		$this->undo_store->forget( $token );

		$object_type = (string) $record['object_type'];
		$moved_to    = null === $record['folder_id'] ? null : (int) $record['folder_id'];
		$ids         = array_map( 'intval', array_keys( $record['previous'] ) );
		$existing    = $this->existing_ids( $ids, $object_type );
		$current     = $this->current_folders( $ids, $object_type );
		$folders     = array();
		$restored    = array();
		$skipped     = array();
		$by_folder   = array();
		foreach ( $record['previous'] as $object_id => $previous_folder_id ) {
			$object_id   = (int) $object_id;
			$is_restored = isset( $existing[ $object_id ] )
				&& $moved_to === $current[ $object_id ]
				&& $this->may_move( $object_id, $object_type, $user );
			if ( ! $is_restored ) {
				$skipped[] = $object_id;
				continue;
			}
			$key = (string) $previous_folder_id;
			if ( ! array_key_exists( $key, $folders ) ) {
				$folders[ $key ] = $this->existing_folder( $previous_folder_id );
			}
			if ( ! $this->file( $object_id, $object_type, $folders[ $key ] ) ) {
				$skipped[] = $object_id;
				continue;
			}
			$restored[]                               = $object_id;
			$by_folder[ (string) $folders[ $key ] ][] = $object_id;
		}

		return $this->with_entry(
			array(
				'restored' => $restored,
				'skipped'  => $skipped,
			),
			$by_folder,
			$object_type
		);
	}

	/**
	 * Hand the filed objects to the entry policy, once per folder they went to.
	 *
	 * @param array                $result      Move or Undo result.
	 * @param array<string, int[]> $by_folder   Folder id as a string ('' for Unfiled) => objects filed there.
	 * @param string               $object_type Object type.
	 * @return array The result, with `storage` (a list, one entry per folder) when the policy did something.
	 */
	private function with_entry( array $result, array $by_folder, $object_type ) {
		if ( null === $this->entry_policy ) {
			return $result;
		}
		$storage = array();
		foreach ( $by_folder as $folder_key => $object_ids ) {
			if ( array() === $object_ids ) {
				continue;
			}
			$folder_id = '' === (string) $folder_key ? null : (int) $folder_key;
			$entered   = $this->entry_policy->filed( $object_ids, $folder_id, $object_type );
			if ( array() !== $entered ) {
				$storage[] = $entered;
			}
		}
		if ( array() !== $storage ) {
			$result['storage'] = $storage;
		}
		return $result;
	}

	/**
	 * Media is moved under the route's library capability, as a single assign is; a host scope asks
	 * its move callback about each object.
	 *
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @param mixed  $user        Current user.
	 * @return bool
	 */
	private function may_move( $object_id, $object_type, $user ) {
		return $this->scope->is_media() || $this->scope->user_can_move( $object_id, $object_type, $user );
	}

	/**
	 * @param string $object_type Object type.
	 * @return \WP_Error|array{code:string,message:string}|null
	 */
	private function invalid_request( $object_type ) {
		if ( ! $this->scope->holds( $object_type ) ) {
			return $this->error( 'wpchill_folders_object_type_not_in_scope', __( 'This folder scope does not hold that object type.', 'modula-best-grid-gallery' ) );
		}
		return null;
	}

	/**
	 * The folder of each object in one read. An object type belongs to one
	 * scope, so its memberships are this scope's.
	 *
	 * @param int[]  $object_ids  Object ids (at most MAX_OBJECTS).
	 * @param string $object_type Object type.
	 * @return array<int, int|null> object_id => its folder, null when unfiled; every id asked about.
	 */
	private function current_folders( array $object_ids, $object_type ) {
		$filed   = $this->memberships->folder_ids_for_objects( $object_ids, $object_type );
		$current = array();
		foreach ( $object_ids as $object_id ) {
			// The earliest membership is the object's folder, as folder_for_object() reads it.
			$current[ $object_id ] = isset( $filed[ $object_id ][0] ) ? (int) $filed[ $object_id ][0] : null;
		}
		return $current;
	}

	/**
	 * @param mixed $folder_id Folder id or null.
	 * @return int|null The folder when it still exists in the scope, else null (Unfiled).
	 */
	private function existing_folder( $folder_id ) {
		if ( null === $folder_id || null === $this->folders->find( (int) $folder_id ) ) {
			return null;
		}
		return (int) $folder_id;
	}

	/**
	 * @param int      $object_id   Object id.
	 * @param string   $object_type Object type.
	 * @param int|null $folder_id   Folder, or null for Unfiled.
	 * @return bool Whether the object is filed there now (false: the folder was deleted meanwhile and the object kept its folder).
	 */
	private function file( $object_id, $object_type, $folder_id ) {
		if ( null === $folder_id ) {
			$this->memberships->clear_for_object( $object_id, $object_type );
			return true;
		}
		$row = $this->memberships->assign( $folder_id, $object_id, $object_type );
		return ! isset( $row['id'] ) || 0 !== (int) $row['id'];
	}

	/**
	 * Which of the ids the provider still reports, in one read. The host's
	 * provider loads these objects, so the per-object move checks that
	 * follow read them from its caches.
	 *
	 * @param int[]  $object_ids  Object ids (at most MAX_OBJECTS).
	 * @param string $object_type Object type.
	 * @return array<int, true> Existing ids as keys.
	 */
	private function existing_ids( array $object_ids, $object_type ) {
		return array_fill_keys( $this->objects->existing_object_ids( $object_ids, $object_type ), true );
	}

	/**
	 * @param array $object_ids Raw ids.
	 * @return int[]|null Unique positive ids in order, or null when empty, too many or one is not positive.
	 */
	private static function normalize_ids( array $object_ids ) {
		$ids = array();
		foreach ( $object_ids as $object_id ) {
			if ( ! is_numeric( $object_id ) || (int) $object_id <= 0 ) {
				return null;
			}
			$ids[ (int) $object_id ] = (int) $object_id;
		}
		$count = count( $ids );
		return $count >= 1 && $count <= self::MAX_OBJECTS ? array_values( $ids ) : null;
	}

	/**
	 * @param mixed $user User object.
	 * @return int
	 */
	private static function user_id( $user ) {
		return is_object( $user ) && isset( $user->ID ) ? (int) $user->ID : 0;
	}

	/**
	 * @param string $code    Error code.
	 * @param string $message Message.
	 * @param int    $status  HTTP status.
	 * @return \WP_Error|array{code:string,message:string,data?:array}
	 */
	private function error( $code, $message, $status = 400 ) {
		if ( class_exists( '\WP_Error', false ) ) {
			return new \WP_Error( $code, $message, array( 'status' => $status ) );
		}
		return array(
			'code'    => $code,
			'message' => $message,
			'data'    => array( 'status' => $status ),
		);
	}
}
