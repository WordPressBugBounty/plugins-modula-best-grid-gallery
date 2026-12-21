<?php
/**
 * Membership repository contract.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Memberships;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Membership_Repository
 */
interface Membership_Repository {

	/**
	 * Assign object to folder (single-folder UX: clears prior memberships for object).
	 * Safe under concurrency: one row per object stays, and a folder that no
	 * longer exists gets none.
	 *
	 * @param int    $folder_id   Folder id.
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return array Membership row; `id` 0 when the folder no longer exists (the object keeps its folder).
	 */
	public function assign( $folder_id, $object_id, $object_type = 'attachment' );

	/**
	 * File an object in one more folder and keep its other folders, as a
	 * tree copy files it (folder delete Undo puts such a place back). Only
	 * while the folder exists, like assign().
	 *
	 * @param int    $folder_id   Folder id.
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return bool Whether the object is in that folder now (false: the folder no longer exists).
	 */
	public function add( $folder_id, $object_id, $object_type = 'attachment' );

	/**
	 * Remove all memberships for an object.
	 *
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return int Rows removed.
	 */
	public function clear_for_object( $object_id, $object_type = 'attachment' );

	/**
	 * Remove all memberships for a folder.
	 *
	 * @param int $folder_id Folder id.
	 * @return int Rows removed.
	 */
	public function clear_for_folder( $folder_id );

	/**
	 * Exclusive media folder location, or null when uncategorized.
	 *
	 * When a tree copy also lists the object, this is the earliest membership.
	 * assign() still clears every membership for the object first.
	 *
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return int|null
	 */
	public function folder_for_object( $object_id, $object_type = 'attachment' );

	/**
	 * Copy direct memberships onto another media folder without moving them.
	 *
	 * Does not clear the source. assign() remains the single-folder filing path.
	 *
	 * @param int    $from_folder_id Source media folder id.
	 * @param int    $to_folder_id   Destination media folder id.
	 * @param string $object_type    Object type.
	 * @return int Rows copied.
	 */
	public function copy_members( $from_folder_id, $to_folder_id, $object_type = 'attachment' );

	/**
	 * Object ids assigned to a folder.
	 *
	 * @param int    $folder_id   Folder id.
	 * @param string $object_type Object type.
	 * @return int[]
	 */
	public function object_ids_in_folder( $folder_id, $object_type = 'attachment' );

	/**
	 * The media folders of many objects, in one read. An object in a tree
	 * copy lists every folder it is in.
	 *
	 * @param int[]  $object_ids  Object ids (callers bound the list).
	 * @param string $object_type Object type.
	 * @return array<int, int[]> object_id => folder ids, earliest membership first; unfiled objects left out.
	 */
	public function folder_ids_for_objects( array $object_ids, $object_type = 'attachment' );

	/**
	 * The members of many folders, in one read.
	 *
	 * @param int[]  $folder_ids  Folder ids (callers bound the list).
	 * @param string $object_type Object type.
	 * @return array<int, int[]> folder_id => object ids in id order (as object_ids_in_folder()), in the
	 *                           order the folders were asked for; empty folders left out.
	 */
	public function object_ids_in_folders( array $folder_ids, $object_type = 'attachment' );

	/**
	 * All memberships for an object type keyed by object id.
	 *
	 * @param string $object_type Object type.
	 * @return array<int,int> object_id => folder_id
	 */
	public function folder_map_for_type( $object_type = 'attachment' );

	/**
	 * Direct membership counts keyed by media folder id.
	 *
	 * @param string $object_type Object type.
	 * @return array<int,int> folder_id => object_count
	 */
	public function counts_by_folder( $object_type = 'attachment' );
}
