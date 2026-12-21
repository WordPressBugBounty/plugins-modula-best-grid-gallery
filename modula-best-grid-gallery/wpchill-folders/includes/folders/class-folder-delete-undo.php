<?php
/**
 * Undo of a local media folder delete: what the delete removed (the folders
 * of the subtree and their files' places) is kept behind a short-lived token
 * for the user who deleted, and put back once.
 *
 * Only local media folders: a folder with storage residence and a host
 * scope's folder get no token. The record keeps folder rows and object ids,
 * never file content; the token is random and carries nothing.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Folders;

use WPChill\Folders\Memberships\Membership_Repository;
use WPChill\Folders\Objects\Foldable_Object_Provider;
use WPChill\Folders\Scopes\Folder_Scope;
use WPChill\Folders\Services\Transfer_State;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folder_Delete_Undo
 */
final class Folder_Delete_Undo {

	// Its own prefix: a move's token has the same shape and must not open this record.
	const TOKEN_PREFIX = 'wpchill_folders_delete_undo_';

	// What remember() hands out: 16 random bytes as hex. Checked before the token names a transient.
	const TOKEN_PATTERN = '/\A[0-9a-f]{32}\z/';

	// Undo is offered while the toast shows; ten minutes bounds a slow request or a toast left open.
	const TTL = 600;

	// Above this many filed files no Undo is offered: putting them back would outlast a request.
	const MAX_OBJECTS = 2000;

	// Ids per read of memberships or of the files that still exist.
	const READ_CHUNK = 500;

	/**
	 * @var Folder_Repository
	 */
	private $folders;

	/**
	 * @var Membership_Repository
	 */
	private $memberships;

	/**
	 * @var Foldable_Object_Provider
	 */
	private $objects;

	/**
	 * @var Transfer_State|null
	 */
	private $transfer_state;

	/**
	 * @param Folder_Repository        $folders        The media scope's folders.
	 * @param Membership_Repository    $memberships    Membership store.
	 * @param Foldable_Object_Provider $objects        Which files still exist.
	 * @param Transfer_State|null      $transfer_state The registered transfer state; null when none runs transfers.
	 */
	public function __construct(
		Folder_Repository $folders,
		Membership_Repository $memberships,
		Foldable_Object_Provider $objects,
		?Transfer_State $transfer_state = null
	) {
		$this->folders        = $folders;
		$this->memberships    = $memberships;
		$this->objects        = $objects;
		$this->transfer_state = $transfer_state;
	}

	/**
	 * What deleting this subtree removes, read before the delete writes. No writes.
	 *
	 * @param int[] $folder_ids The media folders the delete removes (Folder_Service::subtree_ids()).
	 * @return array|null The snapshot, or null when no Undo is offered: a folder is missing or on
	 *                    storage, or the subtree holds more than MAX_OBJECTS files.
	 */
	public function capture( array $folder_ids ) {
		$rows = $this->local_rows( $folder_ids );
		if ( null === $rows ) {
			return null;
		}

		$ids     = array_keys( $rows );
		$members = array();
		$kept    = array();
		$count   = 0;
		foreach ( Folder_Scope::media()->object_types() as $object_type ) {
			$by_folder = $this->memberships->object_ids_in_folders( $ids, $object_type );
			if ( array() === $by_folder ) {
				continue;
			}
			$object_ids = array_keys( self::places_by_object( $by_folder ) );
			$count     += count( $object_ids );
			if ( $count > self::MAX_OBJECTS ) {
				return null;
			}
			$members[ $object_type ] = $by_folder;
			// Folders outside the subtree (a tree copy's) stay through the delete: Undo compares against them.
			$kept[ $object_type ] = array_filter( $this->places_outside( $object_ids, $object_type, $ids ) );
		}

		return array(
			'folders' => self::parent_first( $rows ),
			'members' => $members,
			'kept'    => $kept,
		);
	}

	/**
	 * Keep a snapshot behind a new token for this user.
	 *
	 * @param array $snapshot What capture() returned.
	 * @param mixed $user     The user who deleted.
	 * @return string|null The token, or null when it could not be stored (no Undo offered).
	 */
	public function remember( array $snapshot, $user ) {
		$snapshot['user_id'] = self::user_id( $user );
		$token               = bin2hex( random_bytes( 16 ) );
		return set_transient( self::TOKEN_PREFIX . $token, $snapshot, self::TTL ) ? $token : null;
	}

	/**
	 * Put the deleted folders back under their ids, then each file in the folders it was in. A
	 * file filed elsewhere since, or deleted or trashed since, is left as it is and named. The
	 * token, the user and the state are checked before the first write; the token works once.
	 *
	 * @param mixed $token The `undo` the delete returned, sent back by the browser.
	 * @param mixed $user  Current user; must be the user who deleted.
	 * @return array|\WP_Error|array{code:string,message:string} {
	 *     @type bool     $complete             False when a folder or a file could not be put back.
	 *     @type int|null $folder_id            The deleted folder, when it is back.
	 *     @type string   $name                 Its name.
	 *     @type bool     $at_top_level         Its parent was deleted since: it is back at the top level.
	 *     @type int[]    $folders_restored     Folders back, parents first.
	 *     @type string[] $folders_not_restored Names of the folders that could not be put back.
	 *     @type int      $files_restored       Files back in every folder they were in.
	 *     @type int[]    $files_moved          Files filed elsewhere since the delete, left there.
	 *     @type int[]    $files_gone           Files deleted or trashed since.
	 *     @type int[]    $files_not_restored   Files whose folder could not be put back, or not filed again.
	 * }
	 */
	public function restore( $token, $user ) {
		if ( ! is_string( $token ) || 1 !== preg_match( self::TOKEN_PATTERN, $token ) ) {
			return $this->error( 'wpchill_folders_undo_invalid', __( 'This Undo is not valid.', 'modula-best-grid-gallery' ) );
		}

		$record = get_transient( self::TOKEN_PREFIX . $token );
		if ( ! self::is_record( $record ) ) {
			return $this->expired();
		}
		if ( self::user_id( $user ) !== (int) $record['user_id'] ) {
			return $this->error( 'wpchill_folders_undo_forbidden', __( 'Sorry, you are not allowed to undo this change.', 'modula-best-grid-gallery' ), 403 );
		}

		$blocked = $this->blocked( $record['folders'] );
		if ( null !== $blocked ) {
			return $blocked;
		}

		// The one gate for a single use: of two requests with this token, one deletes it.
		if ( ! delete_transient( self::TOKEN_PREFIX . $token ) ) {
			return $this->expired();
		}

		return $this->put_back( $record );
	}

	/**
	 * @param int[] $folder_ids Folder ids.
	 * @return array<int, array>|null The rows by id, or null when one is missing or on storage.
	 */
	private function local_rows( array $folder_ids ) {
		$wanted = array_fill_keys( array_map( 'intval', $folder_ids ), true );
		$rows   = array();
		foreach ( $this->folders->all_flat() as $row ) {
			$id = (int) $row['id'];
			if ( ! isset( $wanted[ $id ] ) ) {
				continue;
			}
			if ( self::has_residence( $row ) ) {
				return null;
			}
			$rows[ $id ] = array(
				'id'            => $id,
				'name'          => (string) $row['name'],
				'slug'          => (string) $row['slug'],
				'parent_id'     => self::nullable_id( $row['parent_id'] ),
				'menu_order'    => (int) $row['menu_order'],
				'owner_user_id' => self::nullable_id( $row['owner_user_id'] ),
				'color'         => isset( $row['color'] ) && '' !== (string) $row['color'] ? (string) $row['color'] : null,
			);
		}
		return count( $rows ) === count( $wanted ) ? $rows : null;
	}

	/**
	 * Why nothing may be written now, if anything: a folder id is taken (another folder holds it,
	 * in any scope), the parent it goes back into is locked by a folder transfer, or that parent has
	 * moved onto storage since the delete (a storage folder's children share its residence, and the
	 * restored folders and their files are local).
	 *
	 * @param array[] $rows Snapshot rows, parents first.
	 * @return \WP_Error|array{code:string,message:string}|null
	 */
	private function blocked( array $rows ) {
		if ( array() !== $this->folders->taken_ids( array_column( $rows, 'id' ) ) ) {
			return $this->error(
				'wpchill_folders_undo_conflict',
				__( 'The folder cannot be put back: another folder now has its place.', 'modula-best-grid-gallery' ),
				409
			);
		}
		$parent_id = $rows[0]['parent_id'];
		if ( null !== $parent_id && null !== $this->transfer_state && $this->transfer_state->is_folder_locked( $parent_id ) ) {
			return $this->error(
				'wpchill_folders_folder_locked',
				__( 'This media folder is locked while a folder transfer is running.', 'modula-best-grid-gallery' ),
				409
			);
		}
		$parent = null === $parent_id ? null : $this->folders->find( $parent_id );
		if ( is_array( $parent ) && self::has_residence( $parent ) ) {
			return $this->error(
				'wpchill_folders_undo_parent_on_storage',
				__( 'The folder cannot be put back: the folder it was in has moved to storage since, and a folder on the site cannot go back inside it.', 'modula-best-grid-gallery' ),
				409
			);
		}
		return null;
	}

	/**
	 * @param array $record The stored snapshot.
	 * @return array What restore() returns on success.
	 */
	private function put_back( array $record ) {
		$root         = $record['folders'][0];
		$at_top_level = null !== $root['parent_id'] && null === $this->folders->find( $root['parent_id'] );
		$restored     = array();
		$not_restored = array();
		foreach ( $record['folders'] as $index => $row ) {
			$is_root = 0 === $index;
			// A subfolder goes back only under its own parent: one that could not leaves its subtree out.
			if ( ! $is_root && ! isset( $restored[ $row['parent_id'] ] ) ) {
				$not_restored[] = $row['name'];
				continue;
			}
			$inserted = $this->insert_folder( $row, $is_root && $at_top_level ? null : $row['parent_id'] );
			if ( ! $inserted ) {
				$not_restored[] = $row['name'];
				continue;
			}
			$restored[ $row['id'] ] = true;
		}

		$root_is_back = isset( $restored[ $root['id'] ] );
		$files        = $this->put_files_back( $record, $restored );
		return array(
			'complete'             => array() === $not_restored && array() === $files['files_not_restored'],
			'folder_id'            => $root_is_back ? $root['id'] : null,
			'name'                 => $root['name'],
			'at_top_level'         => $root_is_back && $at_top_level,
			'folders_restored'     => array_keys( $restored ),
			'folders_not_restored' => $not_restored,
		) + $files;
	}

	/**
	 * @param array    $row       Snapshot row.
	 * @param int|null $parent_id Parent it goes back under.
	 * @return bool Whether the folder is back under its id.
	 */
	private function insert_folder( array $row, $parent_id ) {
		$inserted = $this->folders->insert(
			array(
				'id'            => $row['id'],
				'name'          => $row['name'],
				'slug'          => $row['slug'],
				'parent_id'     => $parent_id,
				'menu_order'    => $row['menu_order'],
				'owner_user_id' => $row['owner_user_id'],
				'color'         => $row['color'],
			)
		);
		return is_array( $inserted ) && (int) $inserted['id'] === $row['id'];
	}

	/**
	 * @param array            $record   The stored snapshot.
	 * @param array<int, true> $restored Folders that are back.
	 * @return array{files_restored:int,files_moved:int[],files_gone:int[],files_not_restored:int[]}
	 */
	private function put_files_back( array $record, array $restored ) {
		$result     = array(
			'files_restored'     => 0,
			'files_moved'        => array(),
			'files_gone'         => array(),
			'files_not_restored' => array(),
		);
		$folder_ids = array_column( $record['folders'], 'id' );
		foreach ( $record['members'] as $object_type => $by_folder ) {
			$places   = self::places_by_object( $by_folder );
			$kept     = isset( $record['kept'][ $object_type ] ) ? $record['kept'][ $object_type ] : array();
			$existing = $this->existing( array_keys( $places ), $object_type );
			$now      = $this->places_outside( array_keys( $places ), $object_type, $folder_ids );
			foreach ( $places as $object_id => $places_before ) {
				$was_kept = isset( $kept[ $object_id ] ) ? $kept[ $object_id ] : array();
				$outcome  = $this->put_file_back( $object_id, $object_type, $places_before, $restored, isset( $existing[ $object_id ] ), $now[ $object_id ] === $was_kept );
				if ( 'restored' === $outcome ) {
					++$result['files_restored'];
					continue;
				}
				$result[ 'files_' . $outcome ][] = $object_id;
			}
		}
		return $result;
	}

	/**
	 * @param int              $object_id   Object id.
	 * @param string           $object_type Object type.
	 * @param int[]            $folder_ids  The subtree folders it was in.
	 * @param array<int, true> $restored    Folders that are back.
	 * @param bool             $exists      Whether the file still exists (not deleted or trashed).
	 * @param bool             $unchanged   Whether its folders are those it kept through the delete.
	 * @return string `restored`, `gone`, `moved` or `not_restored`.
	 */
	private function put_file_back( $object_id, $object_type, array $folder_ids, array $restored, $exists, $unchanged ) {
		if ( ! $exists ) {
			return 'gone';
		}
		if ( ! $unchanged ) {
			return 'moved';
		}
		$filed = 0;
		foreach ( array_intersect( $folder_ids, array_keys( $restored ) ) as $folder_id ) {
			$added  = $this->memberships->add( $folder_id, $object_id, $object_type );
			$filed += $added ? 1 : 0;
		}
		// Every place, or the file is named: a folder not back, or a place not written, leaves it out.
		return count( $folder_ids ) === $filed ? 'restored' : 'not_restored';
	}

	/**
	 * Each file's folders outside these, in reads of READ_CHUNK files.
	 *
	 * @param int[]  $object_ids  Object ids.
	 * @param string $object_type Object type.
	 * @param int[]  $folder_ids  Folders left out.
	 * @return array<int, int[]> object id => its other folders, sorted; every id asked about.
	 */
	private function places_outside( array $object_ids, $object_type, array $folder_ids ) {
		$places = array_fill_keys( $object_ids, array() );
		foreach ( array_chunk( $object_ids, self::READ_CHUNK ) as $chunk ) {
			foreach ( $this->memberships->folder_ids_for_objects( $chunk, $object_type ) as $object_id => $filed ) {
				$others = array_values( array_diff( array_map( 'intval', $filed ), $folder_ids ) );
				sort( $others );
				$places[ (int) $object_id ] = $others;
			}
		}
		return $places;
	}

	/**
	 * @param int[]  $object_ids  Object ids.
	 * @param string $object_type Object type.
	 * @return array<int, true> The ids that still exist, as keys.
	 */
	private function existing( array $object_ids, $object_type ) {
		$existing = array();
		foreach ( array_chunk( $object_ids, self::READ_CHUNK ) as $chunk ) {
			$existing += array_fill_keys( $this->objects->existing_object_ids( $chunk, $object_type ), true );
		}
		return $existing;
	}

	/**
	 * @param array<int, int[]> $by_folder folder id => object ids.
	 * @return array<int, int[]> object id => the folders it was in.
	 */
	private static function places_by_object( array $by_folder ) {
		$places = array();
		foreach ( $by_folder as $folder_id => $object_ids ) {
			foreach ( $object_ids as $object_id ) {
				$places[ (int) $object_id ][] = (int) $folder_id;
			}
		}
		return $places;
	}

	/**
	 * The subtree's rows, each after its parent (the root first).
	 *
	 * @param array<int, array> $rows Rows by id.
	 * @return array[]
	 */
	private static function parent_first( array $rows ) {
		$children = array();
		$queue    = array();
		foreach ( $rows as $id => $row ) {
			$parent_id = $row['parent_id'];
			if ( null === $parent_id || ! isset( $rows[ $parent_id ] ) ) {
				$queue[] = $id;
				continue;
			}
			$children[ $parent_id ][] = $id;
		}

		$ordered = array();
		while ( array() !== $queue ) {
			$id        = array_shift( $queue );
			$ordered[] = $rows[ $id ];
			$queue     = array_merge( $queue, isset( $children[ $id ] ) ? $children[ $id ] : array() );
		}
		return $ordered;
	}

	/**
	 * @param mixed $record Stored value.
	 * @return bool Whether it is a snapshot this class stored.
	 */
	private static function is_record( $record ) {
		return is_array( $record )
			&& isset( $record['user_id'], $record['folders'][0], $record['members'], $record['kept'] )
			&& is_array( $record['members'] )
			&& is_array( $record['kept'] );
	}

	/**
	 * @param array $row Raw folder row.
	 * @return bool
	 */
	private static function has_residence( array $row ) {
		foreach ( array( 'connection_id', 'remote_prefix' ) as $key ) {
			if ( isset( $row[ $key ] ) && '' !== trim( (string) $row[ $key ] ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * @param mixed $id Stored id.
	 * @return int|null
	 */
	private static function nullable_id( $id ) {
		return null === $id || '' === $id || 0 === (int) $id ? null : (int) $id;
	}

	/**
	 * @param mixed $user User object.
	 * @return int
	 */
	private static function user_id( $user ) {
		return is_object( $user ) && isset( $user->ID ) ? (int) $user->ID : 0;
	}

	/**
	 * @return \WP_Error|array{code:string,message:string}
	 */
	private function expired() {
		return $this->error( 'wpchill_folders_undo_expired', __( 'This change can no longer be undone.', 'modula-best-grid-gallery' ), 404 );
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
