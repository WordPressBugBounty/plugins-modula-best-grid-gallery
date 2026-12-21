<?php
/**
 * A new upload never gets a name an offloaded attachment still names.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Attachment_Name_Reservation
 *
 * `wp_unique_filename()` looks only at the disk. An offloaded attachment keeps its old uploads path
 * as `_wp_attached_file` with no file there, so a second upload of the same name would land on it,
 * and deleting the first attachment would delete the second one's files (review-fable B2). The
 * `wp_unique_filename` filter moves such an upload on to the next free number, as WordPress does
 * for a name taken on disk.
 */
final class Attachment_Name_Reservation {

	/**
	 * Numbers tried after the name WordPress chose.
	 */
	const MAX_TRIES = 100;

	/**
	 * @var int Attachment whose own names are not reserved against it (its onload chooses them).
	 */
	private static $owner = 0;

	/**
	 * @var bool Whether reserve() is choosing a name (its own wp_unique_filename() calls pass through).
	 */
	private static $choosing = false;

	/**
	 * @return void
	 */
	public static function register() {
		if ( function_exists( 'add_filter' ) ) {
			add_filter( 'wp_unique_filename', array( __CLASS__, 'reserve' ), 10, 3 );
		}
	}

	/**
	 * Choose names for an attachment: the names it already has are free for it.
	 *
	 * @param int      $attachment_id Attachment id.
	 * @param callable $choose        Calls wp_unique_filename().
	 * @return mixed What $choose returns.
	 */
	public static function for_attachment( $attachment_id, callable $choose ) {
		$previous    = self::$owner;
		self::$owner = (int) $attachment_id;
		try {
			return $choose();
		} finally {
			self::$owner = $previous;
		}
	}

	/**
	 * `wp_unique_filename`: a name an offloaded attachment names becomes the first free name-N.ext.
	 *
	 * @param string $filename Name WordPress chose (free on disk).
	 * @param string $ext      Extension with its dot.
	 * @param string $dir      Absolute directory.
	 * @return string
	 */
	public static function reserve( $filename, $ext, $dir ) {
		$filename = (string) $filename;
		if ( self::$choosing || ! self::is_reserved( $dir, $filename ) ) {
			return $filename;
		}
		self::$choosing = true;
		try {
			return self::next_free( (string) $dir, $filename, (string) $ext );
		} finally {
			self::$choosing = false;
		}
	}

	/**
	 * @param string $dir      Absolute directory.
	 * @param string $filename Name WordPress chose.
	 * @param string $ext      Extension with its dot.
	 * @return string The first name-N.ext that is free on disk and not reserved.
	 */
	private static function next_free( $dir, $filename, $ext ) {
		$stem = '' !== $ext && substr( $filename, -strlen( $ext ) ) === $ext ? substr( $filename, 0, -strlen( $ext ) ) : $filename;
		for ( $number = 1; $number <= self::MAX_TRIES; $number++ ) {
			$candidate = wp_unique_filename( $dir, $stem . '-' . $number . $ext );
			if ( ! self::is_reserved( $dir, $candidate ) ) {
				return $candidate;
			}
		}
		// Every number is named by someone: a random suffix, still checked on disk by WordPress.
		return wp_unique_filename( $dir, $stem . '-' . strtolower( wp_generate_password( 8, false ) ) . $ext );
	}

	/**
	 * @param string $dir      Absolute directory.
	 * @param string $filename File name.
	 * @return bool Whether an offloaded attachment (other than the owner) names the file. Local
	 *              attachments are not asked: their files are on disk, where WordPress already looks.
	 */
	private static function is_reserved( $dir, $filename ) {
		$relative = Local_File_Owners::uploads_relative( rtrim( (string) $dir, '/\\' ) . '/' . $filename );
		if ( '' === $relative ) {
			// Not under uploads: no attachment names it.
			return false;
		}
		$named = Local_File_Owners::named_by_offloaded( array( $relative ), self::$owner );
		// When the database cannot tell, the upload keeps WordPress's name: Attachment_Deletion still
		// keeps the files at delete time, and a failing read is not retried for every number.
		return is_array( $named ) && array() !== $named;
	}
}
