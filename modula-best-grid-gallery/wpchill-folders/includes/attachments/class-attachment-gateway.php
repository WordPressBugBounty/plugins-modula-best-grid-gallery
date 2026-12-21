<?php
/**
 * Attachment filesystem / post gateway for file ops.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Attachments;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Attachment_Gateway
 */
interface Attachment_Gateway {

	/**
	 * @param int $attachment_id Attachment id.
	 * @return array|null { id, title, file, url, mime, contents? }
	 */
	public function get( $attachment_id );

	/**
	 * @param int    $attachment_id Attachment id.
	 * @param string $relative_file Relative uploads path.
	 * @param string $url           Public URL.
	 * @param string $title         Post title.
	 * @return bool
	 */
	public function rename_file( $attachment_id, $relative_file, $url, $title );

	/**
	 * Overwrite bytes at the current attached file path (keep basename).
	 *
	 * @param int    $attachment_id Attachment id.
	 * @param string $contents      New file bytes.
	 * @param string $mime          Mime type.
	 * @return bool
	 */
	public function replace_bytes( $attachment_id, $contents, $mime );

	/**
	 * Duplicate attachment; returns new id.
	 *
	 * @param int $attachment_id Source id.
	 * @return int|\WP_Error|array
	 */
	public function duplicate( $attachment_id );

	/**
	 * @param int $attachment_id Attachment id.
	 * @return bool Whether metadata generation and persistence were confirmed.
	 */
	public function regenerate_metadata( $attachment_id );

	/**
	 * @param int    $post_id  Post id.
	 * @param string $content  New content.
	 * @return void
	 */
	public function update_post_content( $post_id, $content );

	/**
	 * @param int $post_id Post id.
	 * @return string
	 */
	public function post_content( $post_id );
}
