<?php
/**
 * How the files of one attachment are named after each other.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class File_Family
 *
 * An attachment is a family of files named after one stem (`a.jpg`,
 * `a-scaled.jpg`, `a-150x150.jpg`). Lite keeps this rule without Pro: the
 * content rewriter reads it to serve a URL saved before an offload
 * (paid-code-to-pro 28). Destination_Key, which chooses where a family goes
 * in a bucket, builds on it.
 */
final class File_Family {

	/**
	 * Suffixes WordPress adds to an original it scaled or rotated; the stem is the name before them.
	 */
	const ORIGINAL_SUFFIXES = array( '-scaled', '-rotated' );

	/**
	 * Name without extension and without a -scaled or -rotated suffix: what a family's files share.
	 *
	 * @param string $file Basename.
	 * @return string
	 */
	public static function stem( $file ) {
		$file = (string) $file;
		$dot  = strrpos( $file, '.' );
		$name = false === $dot ? $file : substr( $file, 0, $dot );
		foreach ( self::ORIGINAL_SUFFIXES as $suffix ) {
			if ( substr( $name, -strlen( $suffix ) ) === $suffix ) {
				return substr( $name, 0, -strlen( $suffix ) );
			}
		}
		return $name;
	}
}
