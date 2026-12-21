<?php
/**
 * What an offload that has not finished has done so far, so the next run can finish it.
 *
 * An offload uploads every file of an attachment before the site depends on
 * any of them, then commits (map, attached file, metadata), then deletes the
 * local files. The record is written before the first upload and removed
 * after the last local file is deleted; a file another attachment still reads
 * from the disk is kept and does not hold the record (ticket 24). While it exists the attachment is not
 * offloaded yet, even when it already has a map: a run from any entry point
 * (library offload, assign into a storage folder, the queue) finishes it.
 *
 * Shape of the record (post meta, one row):
 * - connection_id, key: where the original goes;
 * - keys: local basename => remote key, for every file of the attachment
 *   (Destination_Key chose them once; a resumed offload reuses them, and
 *   other offloads do not choose them meanwhile);
 * - created: whether the original's key was empty before this offload's
 *   first PUT (true), held an object already (false), or could not be told
 *   (null); only an object the offload created is ever deleted by it;
 * - uploaded: keys whose PUT was confirmed, not uploaded again on resume;
 * - fingerprints: key => the local file each confirmed upload read
 *   (fingerprint(): path, size, mtime). When a file changed since, or the
 *   attachment gained a file the record did not plan (the image was edited
 *   or replaced between two runs), the record no longer describes the
 *   attachment: the next run undoes it and offloads anew (ticket 28);
 * - local: absolute paths of the local files deleted once committed (except
 *   those another attachment names, Local_File_Owners::named_by_local());
 * - multipart: key => the state of a large file's upload in parts
 *   (Large_File_Transfer: upload_id, size, mtime, part_bytes, etags), so the
 *   next run sends only the parts not confirmed (ticket 16);
 * - updated: when the record was last saved (save() stamps it at every start,
 *   part and confirmed upload). A record with no progress for ABANDONED_AFTER
 *   was left by a worker that died: the storage
 *   check reports it, and its repair undoes it (ticket 35).
 *
 * A size whose upload failed is dropped from the metadata (its URL would not
 * answer) and kept in a second row, so the result and the scan can name it.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Offload_Progress
 */
final class Offload_Progress {

	/**
	 * The record of an offload that has not finished.
	 */
	const META_UNFINISHED = '_wpchill_storage_offload_unfinished';

	/**
	 * Sizes the offload could not upload: size name => {file, code, message}.
	 */
	const META_SIZES_NOT_UPLOADED = '_wpchill_storage_sizes_not_uploaded';

	/**
	 * Most unfinished records read when choosing a destination.
	 */
	const RESERVED_READ_LIMIT = 500;

	/**
	 * Most attachments with a record one storage check batch reads above its cursor.
	 */
	const CANDIDATE_READ_LIMIT = 500;

	/**
	 * Seconds without progress after which an unfinished offload is abandoned: the same day after
	 * which the storage check aborts an untouched upload (decision O). A live offload saves its record
	 * at its start, after every part and after every confirmed upload, within minutes.
	 */
	const ABANDONED_AFTER = DAY_IN_SECONDS;

	/**
	 * @param int $attachment_id Attachment id.
	 * @return array{connection_id:string,key:string,keys:array<string,string>,created:bool|null,uploaded:string[],fingerprints:array<string,array{path:string,size:int,mtime:int}>,local:string[],multipart:array<string,array>,updated:int}|null
	 *         keys is empty in a record written before ticket 08 (sizes then go next to the key under their
	 *         local names); fingerprints lacks the uploads confirmed before ticket 28; updated is 0 in a
	 *         record saved before ticket 35 (its age is not known).
	 */
	public static function find( $attachment_id ) {
		if ( ! function_exists( 'get_post_meta' ) ) {
			return null;
		}
		$record = get_post_meta( (int) $attachment_id, self::META_UNFINISHED, true );
		if ( ! is_array( $record ) || empty( $record['connection_id'] ) || empty( $record['key'] ) ) {
			return null;
		}
		return array(
			'connection_id' => (string) $record['connection_id'],
			'key'           => (string) $record['key'],
			'keys'          => isset( $record['keys'] ) && is_array( $record['keys'] ) ? array_map( 'strval', $record['keys'] ) : array(),
			'created'       => isset( $record['created'] ) && is_bool( $record['created'] ) ? $record['created'] : null,
			'uploaded'      => isset( $record['uploaded'] ) && is_array( $record['uploaded'] ) ? array_values( array_map( 'strval', $record['uploaded'] ) ) : array(),
			'fingerprints'  => isset( $record['fingerprints'] ) && is_array( $record['fingerprints'] ) ? self::valid_fingerprints( $record['fingerprints'] ) : array(),
			'local'         => isset( $record['local'] ) && is_array( $record['local'] ) ? array_values( array_map( 'strval', $record['local'] ) ) : array(),
			'multipart'     => isset( $record['multipart'] ) && is_array( $record['multipart'] ) ? $record['multipart'] : array(),
			'updated'       => isset( $record['updated'] ) ? (int) $record['updated'] : 0,
		);
	}

	/**
	 * Whether an unfinished offload was abandoned: its worker died and no run has made progress on it
	 * for ABANDONED_AFTER (ticket 35), whether or not a large file was in parts (maintainer,
	 * 2026-11-25). Whether a transfer still owns it, and whether it committed, are its callers' questions.
	 *
	 * @param array $record As find() gave it.
	 * @param int   $now    Current time.
	 * @return bool
	 */
	public static function is_abandoned( array $record, $now ) {
		return $record['updated'] < (int) $now - self::ABANDONED_AFTER;
	}

	/**
	 * The keys whose objects the offload's own PUTs created: the confirmed uploads, when the original's
	 * key was confirmed empty before the first PUT. Only those are deleted when it is undone (decision
	 * H); an object at a key that was not confirmed empty may not be the plugin's (decision B).
	 *
	 * @param array $record As find() gave it.
	 * @return string[]
	 */
	public static function created_keys( array $record ) {
		return true === $record['created'] ? $record['uploaded'] : array();
	}

	/**
	 * Forget a confirmed upload whose object was deleted, so a later run uploads it again. The record
	 * keeps its age: undoing it is not progress.
	 *
	 * @param int    $attachment_id Attachment id.
	 * @param string $key           Key of the deleted object.
	 * @return void
	 */
	public static function drop_uploaded( $attachment_id, $key ) {
		$record = function_exists( 'get_post_meta' ) ? get_post_meta( (int) $attachment_id, self::META_UNFINISHED, true ) : null;
		if ( ! is_array( $record ) || ! isset( $record['uploaded'] ) || ! is_array( $record['uploaded'] ) ) {
			return;
		}
		$record['uploaded'] = array_values( array_diff( $record['uploaded'], array( (string) $key ) ) );
		unset( $record['fingerprints'][ (string) $key ] );
		update_post_meta( (int) $attachment_id, self::META_UNFINISHED, $record );
	}

	/**
	 * Attachments with an unfinished offload, for the storage check: one that is not mapped and not in a
	 * storage folder is no other candidate of it.
	 *
	 * @param int $after Only ids above this one.
	 * @return int[] Ascending, at most CANDIDATE_READ_LIMIT.
	 */
	public static function attachment_ids( $after = 0 ) {
		global $wpdb;
		if ( ! isset( $wpdb ) || ! isset( $wpdb->postmeta ) ) {
			return array();
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- One bounded, indexed read per check batch; few rows carry this key.
		$ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT DISTINCT post_id FROM {$wpdb->postmeta} WHERE meta_key = %s AND post_id > %d ORDER BY post_id ASC LIMIT %d",
				self::META_UNFINISHED,
				(int) $after,
				self::CANDIDATE_READ_LIMIT
			)
		);
		return array_map( 'intval', is_array( $ids ) ? $ids : array() );
	}

	/**
	 * What identifies a local file's bytes between two runs, as Large_File_Transfer tells a changed source.
	 *
	 * @param string $path Absolute path.
	 * @return array{path:string,size:int,mtime:int}|null Null when no file is there.
	 */
	public static function fingerprint( $path ) {
		$path = (string) $path;
		clearstatcache( true, $path );
		if ( ! is_file( $path ) ) {
			return null;
		}
		return array(
			'path'  => $path,
			'size'  => (int) filesize( $path ),
			'mtime' => (int) filemtime( $path ),
		);
	}

	/**
	 * Whether the file a fingerprint was taken of now holds other bytes. A file that is gone has not
	 * changed: the offload drops what it cannot upload.
	 *
	 * @param array{path:string,size:int,mtime:int} $fingerprint As fingerprint() gave it.
	 * @return bool
	 */
	public static function has_changed( array $fingerprint ) {
		$now = self::fingerprint( $fingerprint['path'] );
		return null !== $now && $now !== $fingerprint;
	}

	/**
	 * @param array $stored Key => fingerprint, as stored.
	 * @return array<string, array{path:string,size:int,mtime:int}> The well-formed entries.
	 */
	private static function valid_fingerprints( array $stored ) {
		$fingerprints = array();
		foreach ( $stored as $key => $fingerprint ) {
			if ( ! is_array( $fingerprint ) || ! isset( $fingerprint['path'], $fingerprint['size'], $fingerprint['mtime'] ) ) {
				continue;
			}
			$fingerprints[ (string) $key ] = array(
				'path'  => (string) $fingerprint['path'],
				'size'  => (int) $fingerprint['size'],
				'mtime' => (int) $fingerprint['mtime'],
			);
		}
		return $fingerprints;
	}

	/**
	 * Keys that unfinished offloads of other attachments on a connection will write.
	 *
	 * Unfinished offloads are few (one per interrupted run, 25 at most per library batch);
	 * the read is capped, and a key an unread record already uploaded is still found by the bucket check.
	 *
	 * @param string $connection_id Connection id.
	 * @param int    $except        Attachment whose own record does not count.
	 * @return string[]
	 */
	public static function reserved_keys( $connection_id, $except ) {
		if ( ! function_exists( 'get_posts' ) ) {
			return array();
		}
		$ids  = get_posts(
			array(
				'post_type'        => 'attachment',
				'post_status'      => 'any',
				'fields'           => 'ids',
				'posts_per_page'   => self::RESERVED_READ_LIMIT,
				'no_found_rows'    => true,
				'suppress_filters' => true, // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.SuppressFilters_suppress_filters -- get_posts()' own default, written out: a plugin's query filter that hid an attachment would hide its reserved keys.
				'meta_key'         => self::META_UNFINISHED, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Few rows carry it; see above.
			)
		);
		$keys = array();
		foreach ( $ids as $id ) {
			$record = (int) $id === (int) $except ? null : self::find( (int) $id );
			if ( null === $record || (string) $connection_id !== $record['connection_id'] ) {
				continue;
			}
			$keys[] = $record['key'];
			$keys   = array_merge( $keys, array_values( $record['keys'] ) );
		}
		return array_values( array_unique( $keys ) );
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return bool Whether an offload of it started and has not finished.
	 */
	public static function is_unfinished( $attachment_id ) {
		return null !== self::find( $attachment_id );
	}

	/**
	 * Whether an attachment is offloaded: it has a map and no offload of it is unfinished.
	 *
	 * @param array|null $map           The attachment's provider map, as the caller read it.
	 * @param int        $attachment_id Attachment id.
	 * @return bool
	 */
	public static function is_offloaded( $map, $attachment_id ) {
		return null !== $map && ! self::is_unfinished( $attachment_id );
	}

	/**
	 * Whether any of an attachment's files may be on storage: it has a map, or an offload of it started.
	 * Operations that write the local file (rename, replace, duplicate) refuse it (ticket 15).
	 *
	 * @param array|null $map           The attachment's provider map, as the caller read it.
	 * @param int        $attachment_id Attachment id.
	 * @return bool
	 */
	public static function is_on_storage( $map, $attachment_id ) {
		return null !== $map || self::is_unfinished( $attachment_id );
	}

	/**
	 * @param int   $attachment_id Attachment id.
	 * @param array $record        Record (see the class comment).
	 * @return void
	 */
	public static function save( $attachment_id, array $record ) {
		if ( function_exists( 'update_post_meta' ) ) {
			$record['updated'] = time();
			update_post_meta( (int) $attachment_id, self::META_UNFINISHED, $record );
		}
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return void
	 */
	public static function clear( $attachment_id ) {
		if ( function_exists( 'delete_post_meta' ) ) {
			delete_post_meta( (int) $attachment_id, self::META_UNFINISHED );
		}
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return array<string, array{file:string,code:string,message:string}>
	 */
	public static function sizes_not_uploaded( $attachment_id ) {
		$sizes = function_exists( 'get_post_meta' ) ? get_post_meta( (int) $attachment_id, self::META_SIZES_NOT_UPLOADED, true ) : array();
		return is_array( $sizes ) ? $sizes : array();
	}

	/**
	 * @param int   $attachment_id Attachment id.
	 * @param array $sizes         Size name => {file, code, message}; empty clears the row.
	 * @return void
	 */
	public static function record_sizes_not_uploaded( $attachment_id, array $sizes ) {
		if ( array() === $sizes ) {
			if ( function_exists( 'delete_post_meta' ) ) {
				delete_post_meta( (int) $attachment_id, self::META_SIZES_NOT_UPLOADED );
			}
			return;
		}
		if ( function_exists( 'update_post_meta' ) ) {
			update_post_meta( (int) $attachment_id, self::META_SIZES_NOT_UPLOADED, $sizes );
		}
	}
}
