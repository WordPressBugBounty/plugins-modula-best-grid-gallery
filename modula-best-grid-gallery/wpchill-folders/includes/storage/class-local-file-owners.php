<?php
/**
 * Which attachments name a local file under uploads.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Local_File_Owners
 *
 * An attachment names a local file when the file is its `_wp_attached_file`, or one of its size files
 * or its `original_image`, which sit next to the attached file (WordPress deletes all of them with
 * the attachment). After an offload, an attachment keeps naming paths that are free on disk, so the
 * library never deletes, uploads as its own, or gives to a new upload a file another attachment names
 * (review-fable B2, I1).
 */
final class Local_File_Owners {

	/**
	 * Rows read per question. A question matching more is answered "named" (the files are kept).
	 */
	const MAX_ROWS = 200;

	/**
	 * Post meta of an onload that has not switched yet (Attachment_Onload::META_KEY): its local files are
	 * the onload's. Kept here because named_by_local() reads it, and this class stays without Pro.
	 */
	const ONLOAD_META_KEY = '_wpchill_storage_onload_unfinished';

	/**
	 * The paths among $relatives that an attachment other than $attachment_id names.
	 *
	 * One read of the database: attached files compared exactly, and the metadata of attachments
	 * that mention a basename, checked in PHP against the directory of their attached file.
	 *
	 * @param string[] $relatives     Uploads-relative paths.
	 * @param int      $attachment_id Attachment left out (0: none).
	 * @return string[]|null The named paths; null when the database cannot be asked (keep every file).
	 */
	public static function named_by_others( array $relatives, $attachment_id = 0 ) {
		return self::named( $relatives, (int) $attachment_id, '' );
	}

	/**
	 * named_by_others(), asking only attachments that are on storage (they have an index row): the paths
	 * their offload freed on disk. Read from the index rows, so a site with nothing offloaded reads none.
	 *
	 * @param string[] $relatives     Uploads-relative paths.
	 * @param int      $attachment_id Attachment left out (0: none).
	 * @return string[]|null The named paths; null when the database cannot be asked.
	 */
	public static function named_by_offloaded( array $relatives, $attachment_id = 0 ) {
		global $wpdb;
		if ( ! isset( $wpdb ) || ! isset( $wpdb->postmeta ) ) {
			return null;
		}
		$offloaded = $wpdb->prepare( "INNER JOIN {$wpdb->postmeta} ix ON ix.post_id = f.post_id AND ix.meta_key = %s", Option_Provider_Map_Repository::INDEX_META_KEY );
		return self::named( $relatives, (int) $attachment_id, $offloaded );
	}

	/**
	 * named_by_others(), asking only attachments that read their files from the disk: those not on
	 * storage, and those on storage whose onload is unfinished (its local files are the onload's). An
	 * attachment served from storage names paths that are free on disk; its files are in the bucket.
	 *
	 * @param string[] $relatives     Uploads-relative paths.
	 * @param int      $attachment_id Attachment left out (0: none).
	 * @return string[]|null The named paths; null when the database cannot be asked.
	 */
	public static function named_by_local( array $relatives, $attachment_id = 0 ) {
		global $wpdb;
		if ( ! isset( $wpdb ) || ! isset( $wpdb->postmeta ) ) {
			return null;
		}
		$local = $wpdb->prepare(
			"AND ( NOT EXISTS ( SELECT 1 FROM {$wpdb->postmeta} ix WHERE ix.post_id = f.post_id AND ix.meta_key = %s )
				OR EXISTS ( SELECT 1 FROM {$wpdb->postmeta} ol WHERE ol.post_id = f.post_id AND ol.meta_key = %s ) )",
			Option_Provider_Map_Repository::INDEX_META_KEY,
			self::ONLOAD_META_KEY
		);
		return self::named( $relatives, (int) $attachment_id, '', $local );
	}

	/**
	 * @param string[] $relatives     Uploads-relative paths.
	 * @param int      $attachment_id Attachment left out (0: none).
	 * @param string   $scope         Prepared JOIN that narrows the attachments asked ('' for all).
	 * @param string   $filter        Prepared `AND …` condition that narrows them ('' for none).
	 * @return string[]|null The named paths; null when the database cannot be asked.
	 */
	private static function named( array $relatives, $attachment_id, $scope, $filter = '' ) {
		$relatives = self::normalized( $relatives );
		if ( array() === $relatives ) {
			return array();
		}
		$rows = self::candidates( $relatives, $attachment_id, $scope, $filter );
		if ( null === $rows ) {
			return null;
		}
		$named = array();
		foreach ( $rows as $row ) {
			$named = array_merge( $named, array_intersect( $relatives, self::names( $row ) ) );
		}
		return array_values( array_unique( $named ) );
	}

	/**
	 * Whether any of $relatives is named by an attachment other than $attachment_id. Fails closed.
	 *
	 * @param string[] $relatives     Uploads-relative paths.
	 * @param int      $attachment_id Attachment left out (0: none).
	 * @return bool True also when the database cannot be asked.
	 */
	public static function any_named_by_others( array $relatives, $attachment_id = 0 ) {
		$named = self::named_by_others( $relatives, $attachment_id );
		return null === $named || array() !== $named;
	}

	/**
	 * @param string $path Absolute path.
	 * @return string The path relative to uploads; '' when it is not under uploads.
	 */
	public static function uploads_relative( $path ) {
		$uploads = function_exists( 'wp_upload_dir' ) ? wp_upload_dir( null, false ) : array();
		$basedir = is_array( $uploads ) && ! empty( $uploads['basedir'] ) ? self::slashes( (string) $uploads['basedir'] ) : '';
		$path    = self::slashes( (string) $path );
		if ( '' === $basedir ) {
			return '';
		}
		$prefix = rtrim( $basedir, '/' ) . '/';
		return 0 === strpos( $path, $prefix ) ? substr( $path, strlen( $prefix ) ) : '';
	}

	/**
	 * Attachments whose attached file is one of the paths, or that sit in the folder of one of the paths
	 * and whose metadata mentions one of their basenames.
	 *
	 * Cost (ticket 25): `meta_value` has no index, so every attached-file row is read, but those are
	 * short. The metadata, which can be large, is read only for attachments in the paths' folders: an
	 * attachment names files next to its attached file only (names()), so one elsewhere never matches.
	 *
	 * @param string[] $relatives     Normalized uploads-relative paths.
	 * @param int      $attachment_id Attachment left out.
	 * @param string   $scope         Prepared JOIN that narrows the attachments asked ('' for all).
	 * @param string   $filter        Prepared `AND …` condition that narrows them ('' for none).
	 * @return array<int, array{attached:string, metadata:string|null}>|null Null when the database cannot be asked.
	 */
	private static function candidates( array $relatives, $attachment_id, $scope, $filter ) {
		global $wpdb;
		if ( ! isset( $wpdb ) || ! isset( $wpdb->postmeta ) ) {
			return null;
		}
		// The attached file as names() reads it: forward slashes, no leading slash.
		$attached   = $wpdb->prepare( "TRIM( LEADING '/' FROM REPLACE( f.meta_value, %s, '/' ) )", '\\' );
		$basenames  = array_values( array_unique( array_map( 'basename', $relatives ) ) );
		$folders    = array_values( array_unique( array_map( array( __CLASS__, 'folder' ), $relatives ) ) );
		$in         = implode( ', ', array_fill( 0, count( $relatives ), '%s' ) );
		$in_folders = implode( ' OR ', array_fill( 0, count( $folders ), "( {$attached} LIKE %s AND {$attached} NOT LIKE %s )" ) );
		// A serialized string is quoted: "name.jpg" matches that file name, not one that ends with it.
		$likes = implode( ' OR ', array_fill( 0, count( $basenames ), 'm.meta_value LIKE %s' ) );
		$args  = array_merge(
			array( $attachment_id ),
			$relatives,
			array_merge( ...array_map( array( __CLASS__, 'in_folder_patterns' ), $folders ) ),
			array_map(
				static function ( $basename ) use ( $wpdb ) {
					return '%"' . $wpdb->esc_like( $basename ) . '"%';
				},
				$basenames
			),
			array( self::MAX_ROWS )
		);
		// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- One placeholder per path, folder and basename, built above (the sniff cannot count them); read before a file is deleted or a name is given, never cached.
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT f.meta_value AS attached, m.meta_value AS metadata FROM {$wpdb->postmeta} f
				{$scope}
				LEFT JOIN {$wpdb->postmeta} m ON m.post_id = f.post_id AND m.meta_key = '_wp_attachment_metadata'
				WHERE f.meta_key = '_wp_attached_file' AND f.post_id <> %d
				AND ( {$attached} IN ( {$in} ) OR ( ( {$in_folders} ) AND ( {$likes} ) ) )
				{$filter}
				LIMIT %d",
				$args
			),
			ARRAY_A
		);
		// phpcs:enable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber
		if ( ! is_array( $rows ) || '' !== (string) $wpdb->last_error || count( $rows ) >= self::MAX_ROWS ) {
			// A failed read, or more mentions than are read: who else names the files is not known.
			return null;
		}
		return $rows;
	}

	/**
	 * @param string $relative Normalized uploads-relative path.
	 * @return string Its folder, '' for the uploads root.
	 */
	private static function folder( $relative ) {
		$slash = strrpos( $relative, '/' );
		return false === $slash ? '' : substr( $relative, 0, $slash );
	}

	/**
	 * @param string $folder Folder, '' for the uploads root.
	 * @return string[] The LIKE and NOT LIKE patterns of an attached file directly in it, not in a subfolder.
	 */
	private static function in_folder_patterns( $folder ) {
		global $wpdb;
		// "_" and "%" in the folder's name are literal.
		$prefix = '' === $folder ? '' : $wpdb->esc_like( $folder ) . '/';
		return array( $prefix . '%', $prefix . '%/%' );
	}

	/**
	 * @param array{attached:string, metadata:string|null} $row Candidate row.
	 * @return string[] Uploads-relative paths the attachment names.
	 */
	private static function names( array $row ) {
		$attached = ltrim( self::slashes( (string) $row['attached'] ), '/' );
		$names    = array( $attached );
		$metadata = isset( $row['metadata'] ) && is_string( $row['metadata'] ) ? maybe_unserialize( $row['metadata'] ) : null;
		if ( ! is_array( $metadata ) ) {
			return $names;
		}
		$files = array();
		if ( ! empty( $metadata['original_image'] ) && is_string( $metadata['original_image'] ) ) {
			$files[] = $metadata['original_image'];
		}
		foreach ( isset( $metadata['sizes'] ) && is_array( $metadata['sizes'] ) ? $metadata['sizes'] : array() as $size ) {
			if ( is_array( $size ) && ! empty( $size['file'] ) && is_string( $size['file'] ) ) {
				$files[] = $size['file'];
			}
		}
		$dir = dirname( $attached );
		foreach ( $files as $file ) {
			// As WordPress deletes them: next to the attached file.
			$names[] = ( '.' === $dir || '' === $dir ? '' : $dir . '/' ) . basename( $file );
		}
		return $names;
	}

	/**
	 * @param string[] $relatives Paths.
	 * @return string[] Non-empty uploads-relative paths with forward slashes, no leading slash.
	 */
	private static function normalized( array $relatives ) {
		$paths = array();
		foreach ( $relatives as $relative ) {
			$path = ltrim( self::slashes( (string) $relative ), '/' );
			if ( '' !== $path ) {
				$paths[] = $path;
			}
		}
		return array_values( array_unique( $paths ) );
	}

	/**
	 * @param string $path Path.
	 * @return string
	 */
	private static function slashes( $path ) {
		return str_replace( '\\', '/', $path );
	}
}
