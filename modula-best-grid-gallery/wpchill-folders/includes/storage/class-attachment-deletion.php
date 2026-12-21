<?php
/**
 * What happens to an attachment's bucket objects when WordPress deletes it.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

use WPChill\Folders\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * Class Attachment_Deletion
 *
 * Decision E: a permanent deletion through WordPress (admin, REST, WP-CLI,
 * another plugin) of an attachment whose objects the plugin uploaded deletes
 * them from the bucket too, as WordPress deletes local files. Adopted objects
 * and maps with no recorded origin are never touched (decision B). Trash does
 * not fire `delete_attachment`, so it deletes nothing.
 *
 * `delete_attachment` runs while the map is still there: the objects are
 * recorded (Pending_Remote_Deletion). `deleted_post` runs once the post row
 * is gone: the `remote_deletion` slot deletes the recorded objects; a failure
 * stays recorded and does not stop the WordPress deletion. With the slot empty
 * (no Pro) nothing is sent: the record waits, and Pro drains it when it is
 * active again (Recorded_Deletion_Drain). The index rows go with the post meta.
 *
 * The library's own deletions (uningest keeps the objects, delete-from-bucket
 * records and deletes them itself) run inside handled_by_library().
 *
 * Local files: a mapped attachment's `_wp_attached_file` names a path its
 * offload freed, where another upload may have landed since (review-fable B2).
 * From `delete_attachment` of a mapped attachment to the `clean_post_cache`
 * after its `deleted_post` (core deletes the files in between),
 * `wp_delete_file` keeps every file another attachment names
 * (Local_File_Owners).
 */
final class Attachment_Deletion {

	/**
	 * @var Provider_Map_Repository|null
	 */
	private static $maps;

	/**
	 * @var array<int, true> Attachments whose objects the running library operation decides about.
	 */
	private static $handled = array();

	/**
	 * @var array<int, true> Attachments recorded by this request's WordPress deletions, to finish after the post goes.
	 */
	private static $captured = array();

	/**
	 * @var array<int, bool> Mapped attachments WordPress is deleting, whose file deletions keep other
	 *      attachments' files; true once `deleted_post` has run (their files are deleted next).
	 */
	private static $guarded = array();

	/**
	 * @param Provider_Map_Repository $maps Provider maps.
	 * @return void
	 */
	public static function register( Provider_Map_Repository $maps ) {
		self::$maps = $maps;
		if ( ! function_exists( 'add_action' ) ) {
			return;
		}
		add_action( 'delete_attachment', array( __CLASS__, 'capture' ), 10, 1 );
		add_action( 'deleted_post', array( __CLASS__, 'finish' ), 10, 1 );
		// wp_delete_attachment() deletes the files after `deleted_post`, then cleans the post cache.
		add_action( 'clean_post_cache', array( __CLASS__, 'release' ), 10, 1 );
		if ( function_exists( 'add_filter' ) ) {
			add_filter( 'wp_delete_file', array( __CLASS__, 'keep_others_file' ), PHP_INT_MAX, 1 );
		}
	}

	/**
	 * Run a library operation's WordPress deletion of one attachment: the hooks leave its objects alone.
	 *
	 * @param int      $attachment_id Attachment id.
	 * @param callable $delete        Calls wp_delete_attachment().
	 * @return mixed What $delete returns.
	 */
	public static function handled_by_library( $attachment_id, callable $delete ) {
		self::$handled[ (int) $attachment_id ] = true;
		try {
			return $delete();
		} finally {
			unset( self::$handled[ (int) $attachment_id ] );
		}
	}

	/**
	 * `delete_attachment`: record the uploaded objects while the map is still readable.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return void
	 */
	public static function capture( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		if ( isset( self::$handled[ $attachment_id ] ) || null === self::$maps ) {
			return;
		}
		$map = self::$maps->find_by_attachment( $attachment_id );
		if ( null !== $map ) {
			// Uploaded or adopted, its attached path can be another attachment's file now.
			self::$guarded[ $attachment_id ] = false;
		}
		if ( Provider_Map::is_uploaded( $map ) ) {
			Pending_Remote_Deletion::record( $attachment_id, $map, Attachment_Objects::own_keys( $attachment_id, $map, self::$maps ) );
			self::$captured[ $attachment_id ] = true;
			return;
		}
		if ( null !== $map ) {
			return;
		}
		if ( null !== Pending_Remote_Deletion::find( $attachment_id ) ) {
			// Objects an onload left to delete: the plugin uploaded them, so they go with the attachment.
			self::$captured[ $attachment_id ] = true;
			return;
		}
		self::capture_unfinished_offload( $attachment_id );
	}

	/**
	 * An offload cut off before its map: the objects its progress record lists are the plugin's uploads.
	 *
	 * Only a record from ticket 08 on (its keys were chosen free); the original
	 * only when the record says the PUT created it (decision H).
	 *
	 * @param int $attachment_id Attachment id.
	 * @return void
	 */
	private static function capture_unfinished_offload( $attachment_id ) {
		$progress = Offload_Progress::find( $attachment_id );
		if ( null === $progress || array() === $progress['keys'] ) {
			return;
		}
		$uploaded = true === $progress['created'] ? $progress['uploaded'] : array_diff( $progress['uploaded'], array( $progress['key'] ) );
		$keys     = Attachment_Objects::deletable( array_values( $uploaded ), $progress['connection_id'], $attachment_id, self::$maps );
		if ( array() === $keys ) {
			return;
		}
		$map = array(
			'connection_id' => $progress['connection_id'],
			'key'           => $progress['key'],
			'origin'        => Provider_Map::ORIGIN_UPLOADED,
		);
		Pending_Remote_Deletion::record( $attachment_id, $map, $keys );
		self::$captured[ $attachment_id ] = true;
	}

	/**
	 * `deleted_post`: delete the objects recorded for an attachment WordPress just deleted.
	 *
	 * @param int $post_id Post id.
	 * @return void
	 */
	public static function finish( $post_id ) {
		$post_id = (int) $post_id;
		if ( isset( self::$guarded[ $post_id ] ) ) {
			// wp_delete_attachment() deletes the files next, then cleans the post cache (release()).
			self::$guarded[ $post_id ] = true;
		}
		if ( ! isset( self::$captured[ $post_id ] ) ) {
			return;
		}
		unset( self::$captured[ $post_id ] );
		// The `remote_deletion` slot: with nothing registered (no Pro) the record waits, and nothing is sent.
		$remote = Plugin::service( 'remote_deletion' );
		if ( null === $remote ) {
			Pending_Remote_Deletion::mark_waiting();
			return;
		}
		// The outcome is in the record: what is left stays there for the scan and a later run.
		$remote->finish_recorded( $post_id );
	}

	/**
	 * `wp_delete_file`, while WordPress deletes a mapped attachment: a file another attachment names is
	 * kept. When the files go, the deleted attachment's own post meta is already gone, so every name
	 * found is another attachment's.
	 *
	 * @param string $file Absolute path WordPress is about to delete.
	 * @return string The path, or '' to keep the file.
	 */
	public static function keep_others_file( $file ) {
		if ( array() === self::$guarded || ! is_string( $file ) || '' === $file || ! file_exists( $file ) ) {
			// Nothing to keep: an offloaded attachment usually has no local file at all.
			return $file;
		}
		$relative = Local_File_Owners::uploads_relative( $file );
		if ( '' === $relative ) {
			return $file;
		}
		return Local_File_Owners::any_named_by_others( array( $relative ) ) ? '' : $file;
	}

	/**
	 * `clean_post_cache`: the guarded attachment's files are deleted once it runs after `deleted_post`.
	 * An earlier clean (a comment count updated while its comments are deleted) changes nothing.
	 *
	 * @param int $post_id Post id.
	 * @return void
	 */
	public static function release( $post_id ) {
		$post_id = (int) $post_id;
		if ( isset( self::$guarded[ $post_id ] ) && true === self::$guarded[ $post_id ] ) {
			unset( self::$guarded[ $post_id ] );
		}
	}
}
