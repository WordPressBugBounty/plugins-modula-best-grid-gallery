<?php
/**
 * Lists children of a source group (live adapter in later tickets).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Source_Group_List_Adapter
 */
interface Source_Group_List_Adapter {

	/**
	 * List children under a remote prefix (empty string = group root).
	 *
	 * @param string $parent_key Remote prefix key, or empty for the group root.
	 * @return array[]|\WP_Error|array{code:string,message:string} Rows with key,
	 *                 name, kind (prefix|object), and ingested (false from
	 *                 adapters; controller flips true when a map exists); an
	 *                 error when the provider could not be listed, so callers
	 *                 can tell an unreachable connection from an empty one.
	 */
	public function list_children( $parent_key = '' );
}
