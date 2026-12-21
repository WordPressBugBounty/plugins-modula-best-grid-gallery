<?php
/**
 * Where an attachment's file lived before the storage feature moved it.
 *
 * Saved content keeps the URL a file had when the content was written. The
 * offload records the uploads-relative path it takes the file from, the onload
 * the bucket URL it takes the file from; Content_Url_Rewriter maps those URLs
 * to the file's current one when the content is served. Each location is its
 * own post meta row, so a file moved several times keeps every old address.
 * WordPress deletes the rows with the attachment.
 *
 * Attachments offloaded before these records existed have none: their old
 * path is not guessed. The consistency scan reports them as
 * content_path_unknown with the path their guid names.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Previous_Locations
 */
final class Previous_Locations {

	/**
	 * Uploads-relative path of the original before an offload, e.g. 2024/05/a.jpg.
	 */
	const META_LOCAL_PATH = '_wpchill_storage_previous_path';

	/**
	 * Bucket URL of the original before an onload, without its scheme: //bucket.host/key.
	 * Only the form served at the time is recorded; content holding another form
	 * (path-style, or a public base URL added later) is not matched.
	 */
	const META_REMOTE_URL = '_wpchill_storage_previous_url';

	/**
	 * Autoloaded answer to "does any record exist": 'yes' or 'no'; absent until first asked.
	 * Only a wrong 'no' would cost something (moved files' old URLs left dead), so it turns to
	 * 'yes' before a record is written and is never turned back: a stale 'yes' costs one lookup
	 * of the record rows.
	 */
	const OPTION_KEY = 'wpchill_folders_storage_previous_locations';

	/**
	 * Keep the answer in step with records any code adds (an import, another plugin), not only ours.
	 *
	 * @return void
	 */
	public static function register() {
		if ( ! function_exists( 'add_action' ) ) {
			return;
		}
		add_action( 'added_post_meta', array( __CLASS__, 'note_added_meta' ), 10, 3 );
	}

	/**
	 * @param int    $meta_id   Meta row id.
	 * @param int    $object_id Post id.
	 * @param string $meta_key  Meta key.
	 * @return void
	 */
	public static function note_added_meta( $meta_id, $object_id, $meta_key ) {
		if ( in_array( $meta_key, self::record_keys(), true ) ) {
			self::note_recorded();
		}
	}

	/**
	 * @param int    $attachment_id Attachment id.
	 * @param string $relative      Uploads-relative path of the original (`_wp_attached_file`).
	 * @return void
	 */
	public static function record_local_path( $attachment_id, $relative ) {
		$relative = str_replace( '\\', '/', (string) $relative );
		// An absolute path is a file outside uploads: it never had an uploads URL.
		if ( '' === $relative || '/' === $relative[0] || 1 === preg_match( '#^[A-Za-z]:/#', $relative ) ) {
			return;
		}
		self::add( $attachment_id, self::META_LOCAL_PATH, $relative );
	}

	/**
	 * @param int    $attachment_id Attachment id.
	 * @param string $url           Public URL of the original on the bucket.
	 * @return void
	 */
	public static function record_remote_url( $attachment_id, $url ) {
		$location = self::scheme_less( $url );
		if ( '' !== $location ) {
			self::add( $attachment_id, self::META_REMOTE_URL, $location );
		}
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return bool Whether an offload recorded where its local file was.
	 */
	public static function has_local_path( $attachment_id ) {
		return function_exists( 'get_post_meta' )
			&& array() !== (array) get_post_meta( (int) $attachment_id, self::META_LOCAL_PATH, false );
	}

	/**
	 * Attachments that moved away from any of these locations.
	 *
	 * The latest claim on a location wins (meta rows in insertion order). A
	 * record is a claim; so is an attachment's `_wp_attached_file`. The offload
	 * deletes the old file, so a later upload may take the same path: its
	 * `_wp_attached_file` row is newer than the record, and the location is
	 * that local attachment's again, not a moved file's.
	 *
	 * Cost (ticket 25): nothing on a site that never recorded a location. Otherwise
	 * one query over the record rows, and `_wp_attached_file` rows (one per
	 * attachment: `meta_value` has no index) are read only for recorded local
	 * paths that hold a file on disk, the only ones a later attachment can hold.
	 *
	 * @param string[] $locations Uploads-relative paths and scheme-less URLs.
	 * @return array<string, int> Location => attachment id that moved away from it.
	 */
	public static function find( array $locations ) {
		global $wpdb;
		$locations = array_values( array_unique( array_filter( array_map( 'strval', $locations ), 'strlen' ) ) );
		// Without WordPress (library CLI tests) no record exists to find.
		if ( array() === $locations || ! isset( $wpdb ) || ! self::any_recorded() ) {
			return array();
		}

		$records = self::latest_records( $locations );
		foreach ( self::newer_claims( $records ) as $location ) {
			unset( $records[ $location ] );
		}
		return array_map(
			static function ( $record ) {
				return $record['id'];
			},
			$records
		);
	}

	/**
	 * The latest record of each location.
	 *
	 * @param string[] $locations Locations.
	 * @return array<string, array{id:int, meta_id:int}> Location => the attachment that recorded it last.
	 */
	private static function latest_records( array $locations ) {
		global $wpdb;
		$placeholders = implode( ', ', array_fill( 0, count( $locations ), '%s' ) );
		$sql          = "SELECT meta_id, post_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key IN (%s, %s) AND meta_value IN ({$placeholders}) ORDER BY meta_id ASC";
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- One lookup for every URL of a rendered post; no core API does it in bulk. $sql holds placeholders only.
		$rows = $wpdb->get_results( $wpdb->prepare( $sql, array_merge( self::record_keys(), $locations ) ), ARRAY_A );

		$records = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			$records[ (string) $row['meta_value'] ] = array(
				'id'      => (int) $row['post_id'],
				'meta_id' => (int) $row['meta_id'],
			);
		}
		return $records;
	}

	/**
	 * Recorded locations another attachment's `_wp_attached_file` claimed after the record.
	 *
	 * A bucket URL is never an attached file, and a later attachment at a local path keeps its
	 * file there (its upload wrote it): a path free on disk needs no question, so a site whose
	 * moved files left nothing behind reads no attached-file row.
	 *
	 * @param array<string, array{id:int, meta_id:int}> $records Location => latest record.
	 * @return string[] Locations that are no longer the recorded attachment's.
	 */
	private static function newer_claims( array $records ) {
		global $wpdb;
		$on_disk = array_values( array_filter( array_keys( $records ), array( __CLASS__, 'holds_local_file' ) ) );
		if ( array() === $on_disk ) {
			return array();
		}

		$placeholders = implode( ', ', array_fill( 0, count( $on_disk ), '%s' ) );
		$sql          = "SELECT meta_id, post_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key = '_wp_attached_file' AND meta_value IN ({$placeholders})";
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- As core's attachment_url_to_postid() matches _wp_attached_file, for the few recorded paths that hold a file. $sql holds placeholders only.
		$rows = $wpdb->get_results( $wpdb->prepare( $sql, $on_disk ), ARRAY_A );

		$claimed = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			$location = (string) $row['meta_value'];
			// The collation compares without case: a row in another case names another file.
			if ( ! isset( $records[ $location ] ) ) {
				continue;
			}
			// An attachment's own file at its recorded location (offloaded under the same key) is no new claim.
			if ( (int) $row['post_id'] !== $records[ $location ]['id'] && (int) $row['meta_id'] > $records[ $location ]['meta_id'] ) {
				$claimed[] = $location;
			}
		}
		return array_values( array_unique( $claimed ) );
	}

	/**
	 * @param string $location Recorded location.
	 * @return bool Whether it is an uploads-relative path with a file on disk.
	 */
	private static function holds_local_file( $location ) {
		if ( 0 === strpos( $location, '//' ) || ! function_exists( 'wp_upload_dir' ) ) {
			return false;
		}
		$uploads = wp_upload_dir( null, false );
		return is_array( $uploads ) && ! empty( $uploads['basedir'] ) && file_exists( rtrim( (string) $uploads['basedir'], '/\\' ) . '/' . $location );
	}

	/**
	 * Whether any location was ever recorded, from the autoloaded answer. The first call on a
	 * site that has none asks the database once; add_option() keeps a 'yes' written meanwhile.
	 *
	 * @return bool True also when the database cannot answer.
	 */
	private static function any_recorded() {
		global $wpdb;
		$answer = get_option( self::OPTION_KEY, '' );
		if ( 'yes' === $answer || 'no' === $answer ) {
			return 'yes' === $answer;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Once per site: whether any record row exists, by its indexed key.
		$found = $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM {$wpdb->postmeta} WHERE meta_key IN (%s, %s) LIMIT 1", self::META_LOCAL_PATH, self::META_REMOTE_URL ) );
		if ( '' !== (string) $wpdb->last_error ) {
			return true;
		}
		$exists = null !== $found;
		add_option( self::OPTION_KEY, $exists ? 'yes' : 'no', '', true );
		return $exists;
	}

	/**
	 * @return void
	 */
	private static function note_recorded() {
		if ( function_exists( 'update_option' ) && 'yes' !== get_option( self::OPTION_KEY, '' ) ) {
			update_option( self::OPTION_KEY, 'yes', true );
		}
	}

	/**
	 * @return string[] The meta keys of records.
	 */
	private static function record_keys() {
		return array( self::META_LOCAL_PATH, self::META_REMOTE_URL );
	}

	/**
	 * A URL without its scheme, so http, https and protocol-relative forms compare equal.
	 *
	 * @param string $url Absolute or protocol-relative URL.
	 * @return string //host/path, '' when it has no host or no path.
	 */
	public static function scheme_less( $url ) {
		$url   = (string) $url;
		$start = strpos( $url, '//' );
		if ( false === $start ) {
			return '';
		}
		$location = substr( $url, $start );
		$path     = strpos( $location, '/', 2 );
		return false === $path || strlen( $location ) === $path + 1 ? '' : $location;
	}

	/**
	 * The location a URL under uploads is recorded as: its uploads-relative path.
	 *
	 * @param string $url Absolute or protocol-relative URL.
	 * @return string Decoded relative path; '' when the URL is not under uploads.
	 */
	public static function uploads_relative( $url ) {
		$location = self::scheme_less( $url );
		$base     = self::uploads_location();
		if ( '' === $location || '' === $base || 0 !== strpos( $location, $base ) ) {
			return '';
		}
		return rawurldecode( substr( $location, strlen( $base ) ) );
	}

	/**
	 * @return string Scheme-less uploads base URL with a trailing slash; '' when unknown.
	 */
	private static function uploads_location() {
		$uploads = function_exists( 'wp_upload_dir' ) ? wp_upload_dir( null, false ) : array();
		$base    = is_array( $uploads ) && ! empty( $uploads['baseurl'] ) ? self::scheme_less( $uploads['baseurl'] ) : '';
		return '' === $base ? '' : rtrim( $base, '/' ) . '/';
	}

	/**
	 * A record that fails to save does not stop the move: the file's URLs stay
	 * right, only old content is not rewritten. For a local path the scan then
	 * reports the attachment as content_path_unknown, as for one moved before
	 * records existed.
	 *
	 * @param int    $attachment_id Attachment id.
	 * @param string $meta_key      Meta key.
	 * @param string $location      Location.
	 * @return void
	 */
	private static function add( $attachment_id, $meta_key, $location ) {
		$attachment_id = (int) $attachment_id;
		if ( $attachment_id < 1 || ! function_exists( 'add_post_meta' ) ) {
			return;
		}
		if ( in_array( $location, (array) get_post_meta( $attachment_id, $meta_key, false ), true ) ) {
			return;
		}
		// Before the row: a render between the two may only look for a record that is not there yet.
		self::note_recorded();
		add_post_meta( $attachment_id, $meta_key, $location );
	}
}
