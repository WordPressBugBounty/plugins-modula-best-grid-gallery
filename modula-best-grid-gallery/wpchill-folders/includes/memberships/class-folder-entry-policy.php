<?php
/**
 * What else happens when media files are filed into a folder or to Unfiled.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Memberships;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Folder_Entry_Policy
 *
 * The membership service files the objects, then hands them to the policy
 * once per change, whichever entry point filed them (a drag, an upload into
 * the open folder, a move of several files, Undo, an ability). The storage
 * library implements it (offload-audit ticket 15): a file entering a storage
 * folder goes to that folder's storage.
 */
interface Folder_Entry_Policy {

	/**
	 * @param int[]    $object_ids  Media objects now filed in the folder (already written).
	 * @param int|null $folder_id   Their folder, or null for Unfiled.
	 * @param string   $object_type Object type.
	 * @return array What the policy did, for the response (`storage`); an empty array when nothing applies.
	 */
	public function filed( array $object_ids, $folder_id, $object_type );
}
