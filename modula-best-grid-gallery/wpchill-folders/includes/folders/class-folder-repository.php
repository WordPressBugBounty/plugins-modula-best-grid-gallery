<?php
/**
 * Folder repository contract.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Folders;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Folder_Repository
 *
 * A repository is a view of one folder scope (ADR 0061), media unless built
 * with for_scope(): it inserts into its scope and finds, lists, updates and
 * deletes only that scope's folders, so a folder never changes scope.
 */
interface Folder_Repository {

	/**
	 * The same store, seen through another folder scope.
	 *
	 * @param string $scope Folder scope id.
	 * @return Folder_Repository
	 */
	public function for_scope( $scope );

	/**
	 * @param array $row Folder row to insert (name, slug, parent_id, menu_order, owner_user_id, connection_id,
	 *                   remote_prefix, color). An `id` puts a deleted folder back under its own id (folder
	 *                   delete Undo); callers check it is free first (taken_ids()).
	 * @return array|null Created folder row with id, in this repository's scope; null when it could not be written.
	 */
	public function insert( array $row );

	/**
	 * Which of these ids a folder row holds, in any scope (ids are shared by every scope).
	 *
	 * @param int[] $ids Folder ids (callers bound the list).
	 * @return int[]
	 */
	public function taken_ids( array $ids );

	/**
	 * @param int $id Folder id.
	 * @return array|null Null when missing or in another scope.
	 */
	public function find( $id );

	/**
	 * @return array[] Flat list of this scope's folder rows.
	 */
	public function all_flat();

	/**
	 * @param int   $id   Folder id.
	 * @param array $data Fields to update.
	 * @return array|null Updated row or null if missing.
	 */
	public function update( $id, array $data );

	/**
	 * @param int $id Folder id.
	 * @return bool True if a row was deleted.
	 */
	public function delete( $id );
}
