<?php
/**
 * An offloaded image cannot be edited or have its sizes regenerated on the site.
 *
 * Its files are in the bucket, not in uploads/: the image editor, thumbnail
 * regeneration and `wp media regenerate` find no local file, and anything that
 * writes new size entries would give them URLs of objects that do not exist
 * (D21). The editor's AJAX action and the REST edit and post-process routes
 * are refused with a clear error. As a last line, a metadata write from
 * outside the library keeps the image's file, dimensions and sizes as stored,
 * and `update_attached_file()` keeps the object key.
 *
 * An attachment whose offload is unfinished (Offload_Progress) is not guarded
 * yet: its offload is the one writing. The library's other writes to a mapped
 * attachment (ingest, onload) go through library_write().
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Offloaded_Image_Guard
 */
final class Offloaded_Image_Guard {

	/**
	 * Error code of a refused edit or regeneration.
	 */
	const CODE = 'wpchill_folders_offloaded_image_locked';

	/**
	 * Metadata keys that describe an image's files; kept as stored on a guarded attachment.
	 */
	const FILE_KEYS = array( 'file', 'width', 'height', 'filesize', 'sizes', 'original_image', 'image_meta' );

	/**
	 * @var Provider_Map_Repository|null
	 */
	private static $maps = null;

	/**
	 * Depth of library writes in progress.
	 *
	 * @var int
	 */
	private static $library_writes = 0;

	/**
	 * @param Provider_Map_Repository $maps Maps.
	 * @return void
	 */
	public static function register( Provider_Map_Repository $maps ) {
		self::$maps = $maps;
		if ( ! function_exists( 'add_filter' ) ) {
			return;
		}
		add_filter( 'wp_update_attachment_metadata', array( __CLASS__, 'keep_stored_files' ), 10, 2 );
		add_filter( 'update_attached_file', array( __CLASS__, 'keep_attached_file' ), 10, 2 );
		add_filter( 'rest_request_before_callbacks', array( __CLASS__, 'refuse_rest_edit' ), 10, 3 );
		// Core's handler runs at priority 1.
		add_action( 'wp_ajax_image-editor', array( __CLASS__, 'refuse_ajax_edit' ), 0 );
	}

	/**
	 * Run a write of the library itself to a mapped attachment's metadata or file.
	 *
	 * @param callable $write Write.
	 * @return mixed What the write returns.
	 */
	public static function library_write( callable $write ) {
		++self::$library_writes;
		try {
			return $write();
		} finally {
			--self::$library_writes;
		}
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return bool Whether the attachment's files are on storage and only the library may change them.
	 */
	public static function is_guarded( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		if ( 0 !== self::$library_writes || null === self::$maps || $attachment_id <= 0 ) {
			return false;
		}
		return Offload_Progress::is_offloaded( self::$maps->find_by_attachment( $attachment_id ), $attachment_id );
	}

	/**
	 * `wp_update_attachment_metadata`: keep what the stored metadata says about a guarded image's files.
	 *
	 * Keys other plugins add (not FILE_KEYS) are written as given.
	 *
	 * @param array|mixed $data          New metadata.
	 * @param int         $attachment_id Attachment id.
	 * @return array|mixed
	 */
	public static function keep_stored_files( $data, $attachment_id ) {
		if ( ! is_array( $data ) || ! self::is_guarded( $attachment_id ) ) {
			return $data;
		}
		$stored = get_post_meta( (int) $attachment_id, '_wp_attachment_metadata', true );
		$stored = is_array( $stored ) ? array_intersect_key( $stored, array_flip( self::FILE_KEYS ) ) : array();
		return array_merge( $stored, array_diff_key( $data, array_flip( self::FILE_KEYS ) ) );
	}

	/**
	 * `update_attached_file`: a guarded attachment keeps its object key.
	 *
	 * @param string $file          New path.
	 * @param int    $attachment_id Attachment id.
	 * @return string
	 */
	public static function keep_attached_file( $file, $attachment_id ) {
		if ( ! self::is_guarded( $attachment_id ) ) {
			return $file;
		}
		return (string) get_post_meta( (int) $attachment_id, '_wp_attached_file', true );
	}

	/**
	 * `rest_request_before_callbacks`: refuse editing an offloaded image or creating its sizes.
	 *
	 * @param mixed  $response Response so far (null to continue).
	 * @param array  $handler  Route handler.
	 * @param object $request  REST request.
	 * @return mixed
	 */
	public static function refuse_rest_edit( $response, $handler, $request ) {
		unset( $handler );
		if ( null !== $response || ! is_object( $request ) || ! method_exists( $request, 'get_route' ) ) {
			return $response;
		}
		if ( ! preg_match( '#^/wp/v2/media/(\d+)/(?:edit|post-process)$#', (string) $request->get_route(), $match ) || ! self::is_guarded( (int) $match[1] ) ) {
			return $response;
		}
		return new \WP_Error( self::CODE, self::message(), array( 'status' => 409 ) );
	}

	/**
	 * `wp_ajax_image-editor`: the Media Library's image editor, before core's handler.
	 *
	 * @return void
	 */
	public static function refuse_ajax_edit() {
		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- Only refuses; core's handler checks the nonce and capability before it acts.
		$attachment_id = isset( $_POST['postid'] ) ? absint( wp_unslash( $_POST['postid'] ) ) : 0;
		if ( self::is_guarded( $attachment_id ) ) {
			wp_send_json_error( array( 'error' => self::message() ) );
		}
	}

	/**
	 * @return string
	 */
	private static function message() {
		return __( 'This image is on storage, so it cannot be edited and its sizes cannot be regenerated on this site. Bring it back to the site first.', 'modula-best-grid-gallery' );
	}
}
