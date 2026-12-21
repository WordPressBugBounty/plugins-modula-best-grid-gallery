<?php
/**
 * Finishes the deletion of an attachment's bucket objects that WordPress recorded.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Services;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Remote_Deletion
 *
 * The `remote_deletion` slot (ADR 0062, part 6). When WordPress deletes an
 * offloaded attachment, the library records its objects (Pending_Remote_Deletion)
 * and hands the record to this service. With no registration the record waits:
 * nothing is sent.
 */
interface Remote_Deletion {

	/**
	 * Delete the objects recorded for an attachment WordPress just deleted. What is left stays recorded.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return mixed Ignored by the library.
	 */
	public function finish_recorded( $attachment_id );
}
