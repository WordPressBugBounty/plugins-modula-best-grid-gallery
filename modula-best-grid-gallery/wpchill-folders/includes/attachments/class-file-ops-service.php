<?php
/**
 * Attachment rename / replace / duplicate.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Attachments;

use WPChill\Folders\Memberships\Membership_Service;
use WPChill\Folders\Usage\Usage_Service;

defined( 'ABSPATH' ) || exit;

/**
 * Class File_Ops_Service
 */
final class File_Ops_Service {

	/**
	 * @var Attachment_Gateway
	 */
	private $gateway;

	/**
	 * @var Usage_Service|null
	 */
	private $usage;

	/**
	 * @var Membership_Service|null
	 */
	private $memberships;

	/**
	 * (attachment_id) => whether the attachment's files are on storage; null when nothing is.
	 *
	 * @var callable|null
	 */
	private $on_storage = null;

	/**
	 * @param Attachment_Gateway       $gateway     Attachment IO.
	 * @param Usage_Service|null       $usage       Usage index (optional).
	 * @param Membership_Service|null  $memberships Memberships (optional).
	 */
	public function __construct(
		Attachment_Gateway $gateway,
		?Usage_Service $usage = null,
		?Membership_Service $memberships = null
	) {
		$this->gateway     = $gateway;
		$this->usage       = $usage;
		$this->memberships = $memberships;
	}

	/**
	 * Files on storage are refused by rename, replace and duplicate (offload-audit ticket 15): each
	 * writes the local file, which an offloaded attachment does not have.
	 *
	 * @param callable $on_storage (attachment_id) => bool.
	 * @return void
	 */
	public function set_storage_check( callable $on_storage ) {
		$this->on_storage = $on_storage;
	}

	/**
	 * @param int    $attachment_id Attachment id.
	 * @param string $operation     rename|replace|duplicate.
	 * @return \WP_Error|array|null The refusal when the attachment is on storage, else null.
	 */
	private function storage_refusal( $attachment_id, $operation ) {
		if ( null === $this->on_storage || ! call_user_func( $this->on_storage, (int) $attachment_id ) ) {
			return null;
		}
		$messages = array(
			'rename'    => __( 'Files on storage cannot be renamed.', 'modula-best-grid-gallery' ),
			'replace'   => __( 'Files on storage cannot be replaced.', 'modula-best-grid-gallery' ),
			'duplicate' => __( 'Files on storage cannot be duplicated.', 'modula-best-grid-gallery' ),
		);

		$message = isset( $messages[ $operation ] ) ? $messages[ $operation ] : __( 'Files on storage cannot be changed here.', 'modula-best-grid-gallery' );
		return $this->error( 'wpchill_folders_file_on_storage', $message, 409 );
	}

	/**
	 * Rename attachment basename; regenerate sizes; rewrite known usage URLs.
	 *
	 * @param array $input attachment_id, filename.
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function rename( array $input ) {
		return \WPChill\Folders\Mutation_Lock::run( 'attachment:' . (int) ( $input['attachment_id'] ?? 0 ), function () use ( $input ) { return $this->rename_locked( $input ); } );
	}
	private function rename_locked( array $input ) {
		$attachment_id = isset( $input['attachment_id'] ) ? (int) $input['attachment_id'] : 0;
		$filename      = isset( $input['filename'] ) ? (string) $input['filename'] : '';

		if ( $attachment_id <= 0 || '' === trim( $filename ) ) {
			return $this->error( 'wpchill_folders_invalid_rename', 'attachment_id and filename are required.' );
		}

		$current = $this->gateway->get( $attachment_id );
		if ( null === $current ) {
			return $this->error( 'wpchill_folders_not_found', 'Attachment not found.', 404 );
		}
		$refusal = $this->storage_refusal( $attachment_id, 'rename' );
		if ( null !== $refusal ) {
			return $refusal;
		}

		$sanitized = $this->sanitize_basename( $filename );
		if ( '' === $sanitized ) {
			return $this->error( 'wpchill_folders_invalid_rename', 'Invalid filename.' );
		}

		$old_base = basename( (string) $current['file'] );
		$old_ext  = strtolower( pathinfo( $old_base, PATHINFO_EXTENSION ) );
		$new_ext  = strtolower( pathinfo( $sanitized, PATHINFO_EXTENSION ) );
		if ( '' === $new_ext ) {
			$sanitized .= $old_ext ? '.' . $old_ext : '';
			$new_ext    = $old_ext;
		}
		if ( $old_ext !== $new_ext ) {
			return $this->error( 'wpchill_folders_invalid_rename', 'Filename extension cannot change.' );
		}
		if ( false !== strpos( $sanitized, '..' ) || false !== strpos( $sanitized, '/' ) || false !== strpos( $sanitized, '\\' ) ) {
			return $this->error( 'wpchill_folders_invalid_rename', 'Invalid filename.' );
		}

		$dir      = dirname( (string) $current['file'] );
		$relative = ( '' !== $dir && '.' !== $dir ) ? $dir . '/' . $sanitized : $sanitized;
		$old_url  = (string) $current['url'];
		$new_url  = preg_replace( '#/[^/]+$#', '/' . $sanitized, $old_url );
		$title    = pathinfo( $sanitized, PATHINFO_FILENAME );

		if ( ! $this->gateway->rename_file( $attachment_id, $relative, $new_url, $title ) ) {
			return $this->error( 'wpchill_folders_rename_failed', 'Could not rename attachment file.', 500 );
		}
		$this->gateway->regenerate_metadata( $attachment_id );

		$urls_rewritten = 0;
		if ( $this->usage && $old_url !== $new_url ) {
			$contents = array();
			foreach ( $this->usage->repository()->post_ids_for_attachment( $attachment_id ) as $post_id ) {
				$contents[ $post_id ] = $this->gateway->post_content( $post_id );
			}
			$result = $this->usage->rewrite_attachment_urls( $attachment_id, $old_url, $new_url, $contents );
			foreach ( $result['contents'] as $post_id => $content ) {
				if ( isset( $contents[ $post_id ] ) && $content !== $contents[ $post_id ] ) {
					$this->gateway->update_post_content( (int) $post_id, $content );
				}
			}
			$urls_rewritten = (int) $result['updated'];
		}

		return array(
			'attachment_id'  => $attachment_id,
			'filename'       => $sanitized,
			'url'            => $new_url,
			'urls_rewritten' => $urls_rewritten,
		);
	}

	/**
	 * Replace file bytes while keeping the public URL / basename.
	 *
	 * @param array $input attachment_id, contents, mime, source_name (ignored for path).
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function replace( array $input ) {
		return \WPChill\Folders\Mutation_Lock::run( 'attachment:' . (int) ( $input['attachment_id'] ?? 0 ), function () use ( $input ) { return $this->replace_locked( $input ); } );
	}
	private function replace_locked( array $input ) {
		$attachment_id = isset( $input['attachment_id'] ) ? (int) $input['attachment_id'] : 0;
		$contents      = isset( $input['contents'] ) ? (string) $input['contents'] : '';
		$mime          = isset( $input['mime'] ) ? (string) $input['mime'] : '';

		if ( $attachment_id <= 0 || '' === $contents ) {
			return $this->error( 'wpchill_folders_invalid_replace', 'attachment_id and file contents are required.' );
		}

		$current = $this->gateway->get( $attachment_id );
		if ( null === $current ) {
			return $this->error( 'wpchill_folders_not_found', 'Attachment not found.', 404 );
		}
		$refusal = $this->storage_refusal( $attachment_id, 'replace' );
		if ( null !== $refusal ) {
			return $refusal;
		}

		if ( '' === $mime ) {
			$mime = isset( $current['mime'] ) ? (string) $current['mime'] : 'application/octet-stream';
		}

		if ( ! $this->gateway->replace_bytes( $attachment_id, $contents, $mime ) ) {
			return $this->error( 'wpchill_folders_replace_failed', 'Could not replace attachment file.', 500 );
		}
		if ( false === $this->gateway->regenerate_metadata( $attachment_id ) ) {
			return $this->error( 'wpchill_folders_metadata_failed', 'File bytes changed but derivative generation could not be confirmed.', 500 );
		}

		return array(
			'attachment_id' => $attachment_id,
			'url'           => (string) $current['url'],
			'filename'      => basename( (string) $current['file'] ),
		);
	}

	/**
	 * Duplicate an attachment; optionally assign to a folder.
	 *
	 * @param array $input attachment_id, folder_id (optional).
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function duplicate( array $input ) {
		$attachment_id = isset( $input['attachment_id'] ) ? (int) $input['attachment_id'] : 0;
		$folder_id     = isset( $input['folder_id'] ) ? (int) $input['folder_id'] : 0;

		if ( $attachment_id <= 0 ) {
			return $this->error( 'wpchill_folders_invalid_duplicate', 'attachment_id is required.' );
		}
		$refusal = $this->storage_refusal( $attachment_id, 'duplicate' );
		if ( null !== $refusal ) {
			return $refusal;
		}

		$new_id = $this->gateway->duplicate( $attachment_id );
		if ( is_array( $new_id ) && isset( $new_id['code'] ) ) {
			return $new_id;
		}
		if ( is_object( $new_id ) && is_a( $new_id, 'WP_Error' ) ) {
			return $new_id;
		}
		$new_id = (int) $new_id;
		if ( $new_id <= 0 ) {
			return $this->error( 'wpchill_folders_duplicate_failed', 'Could not duplicate attachment.', 500 );
		}

		$this->gateway->regenerate_metadata( $new_id );

		$assigned_folder = null;
		if ( $folder_id > 0 && $this->memberships ) {
			$result = $this->memberships->assign(
				array(
					'folder_id'   => $folder_id,
					'object_id'   => $new_id,
					'object_type' => 'attachment',
				)
			);
			if ( ! $this->is_error( $result ) ) {
				$assigned_folder = $folder_id;
			}
		}

		$dup = $this->gateway->get( $new_id );

		return array(
			'attachment_id' => $new_id,
			'source_id'     => $attachment_id,
			'folder_id'     => $assigned_folder,
			'url'           => $dup ? (string) $dup['url'] : '',
			'filename'      => $dup ? basename( (string) $dup['file'] ) : '',
		);
	}

	/**
	 * @param string $filename Raw filename.
	 * @return string
	 */
	private function sanitize_basename( $filename ) {
		$filename = basename( str_replace( array( '\\', "\0" ), array( '/', '' ), (string) $filename ) );
		if ( function_exists( 'sanitize_file_name' ) ) {
			return (string) sanitize_file_name( $filename );
		}
		$filename = preg_replace( '/[^A-Za-z0-9._\-]+/', '-', $filename );
		$filename = preg_replace( '/-+/', '-', (string) $filename );
		$info     = pathinfo( (string) $filename );
		$base     = isset( $info['filename'] ) ? (string) $info['filename'] : '';
		$ext      = isset( $info['extension'] ) ? (string) $info['extension'] : '';
		$base     = trim( $base, '.-' );
		$filename = $ext ? $base . '.' . $ext : $base;
		return strtolower( (string) $filename );
	}

	/**
	 * @param mixed $value Value.
	 * @return bool
	 */
	private function is_error( $value ) {
		if ( is_object( $value ) && is_a( $value, 'WP_Error' ) ) {
			return true;
		}
		return is_array( $value ) && isset( $value['code'], $value['message'] );
	}

	/**
	 * @param string $code    Code.
	 * @param string $message Message.
	 * @param int    $status  Status.
	 * @return \WP_Error|array
	 */
	private function error( $code, $message, $status = 400 ) {
		if ( class_exists( '\WP_Error', false ) ) {
			return new \WP_Error( $code, $message, array( 'status' => $status ) );
		}
		return array(
			'code'    => $code,
			'message' => $message,
			'data'    => array( 'status' => $status ),
		);
	}
}
