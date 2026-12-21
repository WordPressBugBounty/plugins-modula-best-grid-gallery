<?php
/**
 * WordPress-backed attachment gateway.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Attachments;

defined( 'ABSPATH' ) || exit;

/**
 * Class Wp_Attachment_Gateway
 */
final class Wp_Attachment_Gateway implements Attachment_Gateway {

	/**
	 * {@inheritdoc}
	 */
	public function get( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		$post          = function_exists( 'get_post' ) ? get_post( $attachment_id ) : null;
		if ( ! $post || 'attachment' !== $post->post_type ) {
			return null;
		}

		$file = function_exists( 'get_post_meta' ) ? (string) get_post_meta( $attachment_id, '_wp_attached_file', true ) : '';
		$url  = function_exists( 'wp_get_attachment_url' ) ? (string) wp_get_attachment_url( $attachment_id ) : '';
		$mime = function_exists( 'get_post_mime_type' ) ? (string) get_post_mime_type( $attachment_id ) : '';

		return array(
			'id'    => $attachment_id,
			'title' => (string) $post->post_title,
			'file'  => $file,
			'url'   => $url,
			'mime'  => $mime,
		);
	}

	/**
	 * {@inheritdoc}
	 */
	public function rename_file( $attachment_id, $relative_file, $url, $title ) {
		$attachment_id = (int) $attachment_id;
		$uploads       = function_exists( 'wp_get_upload_dir' ) ? wp_get_upload_dir() : null;
		if ( empty( $uploads['basedir'] ) ) {
			return false;
		}

		$current = $this->get( $attachment_id );
		if ( null === $current || '' === $current['file'] ) {
			return false;
		}

		$old_abs = trailingslashit( $uploads['basedir'] ) . ltrim( (string) $current['file'], '/' );
		$new_abs = trailingslashit( $uploads['basedir'] ) . ltrim( (string) $relative_file, '/' );

		if ( ! is_readable( $old_abs ) ) {
			return false;
		}

		$new_dir = dirname( $new_abs );
		if ( ! is_dir( $new_dir ) && function_exists( 'wp_mkdir_p' ) ) {
			wp_mkdir_p( $new_dir );
		}

		if ( $old_abs !== $new_abs ) {
			if ( file_exists( $new_abs ) ) {
				return false;
			}
			// phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged, WordPress.WP.AlternativeFunctions.rename_rename -- A move inside the uploads folder whose failure is the return value; WP_Filesystem may ask for FTP credentials, which this request cannot collect.
			if ( ! @rename( $old_abs, $new_abs ) ) {
				return false;
			}
		}

		update_post_meta( $attachment_id, '_wp_attached_file', ltrim( (string) $relative_file, '/' ) );
		wp_update_post(
			array(
				'ID'         => $attachment_id,
				'post_title' => (string) $title,
				'guid'       => (string) $url,
			)
		);

		return true;
	}

	/**
	 * {@inheritdoc}
	 */
	public function replace_bytes( $attachment_id, $contents, $mime ) {
		$attachment_id = (int) $attachment_id;
		$uploads       = wp_get_upload_dir();
		$current       = $this->get( $attachment_id );
		if ( null === $current || '' === $current['file'] || empty( $uploads['basedir'] ) ) {
			return false;
		}

		$abs = trailingslashit( $uploads['basedir'] ) . ltrim( (string) $current['file'], '/' );
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		if ( false === file_put_contents( $abs, $contents ) ) {
			return false;
		}

		wp_update_post(
			array(
				'ID'             => $attachment_id,
				'post_mime_type' => (string) $mime,
			)
		);

		return true;
	}

	/**
	 * {@inheritdoc}
	 */
	public function duplicate( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		$current       = $this->get( $attachment_id );
		if ( null === $current ) {
			return new \WP_Error( 'wpchill_folders_not_found', 'Attachment not found.', array( 'status' => 404 ) );
		}

		$uploads = wp_get_upload_dir();
		$old_abs = trailingslashit( $uploads['basedir'] ) . ltrim( (string) $current['file'], '/' );
		if ( ! is_readable( $old_abs ) ) {
			return new \WP_Error( 'wpchill_folders_duplicate_failed', 'Source file missing.', array( 'status' => 500 ) );
		}

		$path_info = pathinfo( (string) $current['file'] );
		$dirname   = isset( $path_info['dirname'] ) ? $path_info['dirname'] : '';
		$filename  = isset( $path_info['filename'] ) ? $path_info['filename'] : 'file';
		$ext       = isset( $path_info['extension'] ) ? $path_info['extension'] : '';
		$unique    = wp_unique_filename(
			trailingslashit( $uploads['basedir'] ) . ( ( '' !== $dirname && '.' !== $dirname ) ? $dirname : '' ),
			$filename . '-copy' . ( $ext ? '.' . $ext : '' )
		);
		$relative  = ( '' !== $dirname && '.' !== $dirname ) ? $dirname . '/' . $unique : $unique;
		$new_abs   = trailingslashit( $uploads['basedir'] ) . ltrim( $relative, '/' );

		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_copy
		if ( ! copy( $old_abs, $new_abs ) ) {
			return new \WP_Error( 'wpchill_folders_duplicate_failed', 'Could not copy file.', array( 'status' => 500 ) );
		}

		$parent = wp_get_post_parent_id( $attachment_id );
		$new_id = wp_insert_attachment(
			array(
				'post_mime_type' => $current['mime'],
				'post_title'     => $current['title'] . ' (Copy)',
				'post_content'   => '',
				'post_status'    => 'inherit',
				'post_parent'    => $parent ? (int) $parent : 0,
			),
			$new_abs
		);

		if ( is_wp_error( $new_id ) || ! $new_id ) {
			return is_wp_error( $new_id ) ? $new_id : new \WP_Error( 'wpchill_folders_duplicate_failed', 'Could not create attachment.', array( 'status' => 500 ) );
		}

		return (int) $new_id;
	}

	/**
	 * {@inheritdoc}
	 */
	public function regenerate_metadata( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		if ( ! function_exists( 'wp_generate_attachment_metadata' ) ) {
			require_once ABSPATH . 'wp-admin/includes/image.php';
		}
		$file = get_attached_file( $attachment_id );
		if ( ! $file ) {
			return false;
		}
		$meta = wp_generate_attachment_metadata( $attachment_id, $file );
		if ( ! is_array( $meta ) || ! $meta ) { return false; }
		wp_update_attachment_metadata( $attachment_id, $meta );
		return wp_get_attachment_metadata( $attachment_id, true ) === $meta;
	}

	/**
	 * {@inheritdoc}
	 */
	public function update_post_content( $post_id, $content ) {
		wp_update_post(
			array(
				'ID'           => (int) $post_id,
				'post_content' => (string) $content,
			)
		);
	}

	/**
	 * {@inheritdoc}
	 */
	public function post_content( $post_id ) {
		$post = get_post( (int) $post_id );
		return $post ? (string) $post->post_content : '';
	}
}
