<?php
/**
 * Attachment usage repository contract.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Usage;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Usage_Repository
 */
interface Usage_Repository {

	/**
	 * Replace all usage rows for a post.
	 *
	 * @param int   $post_id Post id.
	 * @param array $rows    List of { attachment_id, context }.
	 * @return void
	 */
	public function replace_for_post( $post_id, array $rows );

	/**
	 * @param int $attachment_id Attachment id.
	 * @return int
	 */
	public function count_for_attachment( $attachment_id );

	/**
	 * @param int $attachment_id Attachment id.
	 * @return array[] Each { post_id, context }.
	 */
	public function list_for_attachment( $attachment_id );

	/**
	 * @param int $attachment_id Attachment id.
	 * @return bool
	 */
	public function has_usage( $attachment_id );

	/**
	 * Distinct post ids that reference the attachment.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return int[]
	 */
	public function post_ids_for_attachment( $attachment_id );
}
