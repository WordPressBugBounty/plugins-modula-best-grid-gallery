<?php
/**
 * In-memory attachment gateway (tests).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Attachments;

defined( 'ABSPATH' ) || exit;

/**
 * Class In_Memory_Attachment_Gateway
 */
final class In_Memory_Attachment_Gateway implements Attachment_Gateway {

	/**
	 * @var array<int,array>
	 */
	private $attachments = array();

	/**
	 * @var array<int,string>
	 */
	private $posts = array();

	/**
	 * @var int
	 */
	private $next_id = 1000;

	/**
	 * @param array<int,array> $attachments Seed attachments.
	 */
	public function __construct( array $attachments = array() ) {
		foreach ( $attachments as $id => $row ) {
			$this->attachments[ (int) $id ] = $row;
		}
	}

	/**
	 * @param int   $id  Id.
	 * @param array $row Row.
	 * @return void
	 */
	public function set_attachment( $id, array $row ) {
		$this->attachments[ (int) $id ] = $row;
	}

	/**
	 * {@inheritdoc}
	 */
	public function get( $attachment_id ) {
		$id = (int) $attachment_id;
		return isset( $this->attachments[ $id ] ) ? $this->attachments[ $id ] : null;
	}

	/**
	 * {@inheritdoc}
	 */
	public function rename_file( $attachment_id, $relative_file, $url, $title ) {
		$id = (int) $attachment_id;
		if ( ! isset( $this->attachments[ $id ] ) ) {
			return false;
		}
		$this->attachments[ $id ]['file']  = (string) $relative_file;
		$this->attachments[ $id ]['url']   = (string) $url;
		$this->attachments[ $id ]['title'] = (string) $title;
		return true;
	}

	/**
	 * {@inheritdoc}
	 */
	public function replace_bytes( $attachment_id, $contents, $mime ) {
		$id = (int) $attachment_id;
		if ( ! isset( $this->attachments[ $id ] ) ) {
			return false;
		}
		$this->attachments[ $id ]['contents'] = (string) $contents;
		$this->attachments[ $id ]['mime']     = (string) $mime;
		return true;
	}

	/**
	 * @param int $attachment_id Id.
	 * @return string
	 */
	public function file_contents( $attachment_id ) {
		$id = (int) $attachment_id;
		return isset( $this->attachments[ $id ]['contents'] ) ? (string) $this->attachments[ $id ]['contents'] : '';
	}

	/**
	 * {@inheritdoc}
	 */
	public function duplicate( $attachment_id ) {
		$src = $this->get( $attachment_id );
		if ( null === $src ) {
			return array(
				'code'    => 'wpchill_folders_not_found',
				'message' => 'Attachment not found.',
			);
		}
		$id                         = $this->next_id++;
		$row                        = $src;
		$row['id']                  = $id;
		$path_info                  = pathinfo( (string) $src['file'] );
		$dirname                    = isset( $path_info['dirname'] ) ? $path_info['dirname'] : '';
		$filename                   = isset( $path_info['filename'] ) ? $path_info['filename'] : 'file';
		$ext                        = isset( $path_info['extension'] ) ? $path_info['extension'] : '';
		$new_base                   = $filename . '-copy' . ( $ext ? '.' . $ext : '' );
		$row['file']                = ( '' !== $dirname && '.' !== $dirname ) ? $dirname . '/' . $new_base : $new_base;
		$row['url']                 = preg_replace( '#/[^/]+$#', '/' . $new_base, (string) $src['url'] );
		$row['title']               = (string) $src['title'] . ' (Copy)';
		$this->attachments[ $id ] = $row;
		return $id;
	}

	/**
	 * {@inheritdoc}
	 */
	public function regenerate_metadata( $attachment_id ) {
		return true;
	}

	/**
	 * {@inheritdoc}
	 */
	public function update_post_content( $post_id, $content ) {
		$this->posts[ (int) $post_id ] = (string) $content;
	}

	/**
	 * {@inheritdoc}
	 */
	public function post_content( $post_id ) {
		$id = (int) $post_id;
		return isset( $this->posts[ $id ] ) ? $this->posts[ $id ] : '';
	}

	/**
	 * Seed post content for rewrite tests.
	 *
	 * @param int    $post_id Post id.
	 * @param string $content Content.
	 * @return void
	 */
	public function seed_post_content( $post_id, $content ) {
		$this->posts[ (int) $post_id ] = (string) $content;
	}
}
