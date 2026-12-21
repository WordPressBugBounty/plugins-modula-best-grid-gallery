<?php
/**
 * A source-group adapter whose provider answers in pages.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Paged_Source_Group_List_Adapter
 *
 * Separate from Source_Group_List_Adapter so adapters registered by host
 * plugins keep working: an adapter without pages is listed as one page.
 */
interface Paged_Source_Group_List_Adapter extends Source_Group_List_Adapter {

	/**
	 * One page of the children under a remote prefix, for a listing that loads as it goes.
	 *
	 * @param string $parent_key Remote prefix key, or empty for the group root.
	 * @param string $cursor     Cursor of the page, '' for the first.
	 * @return array{children: array[], next_cursor: string}|\WP_Error|array{code:string,message:string}
	 *         Rows as list_children() returns them; next_cursor is '' on the last page.
	 */
	public function list_children_page( $parent_key = '', $cursor = '' );
}
