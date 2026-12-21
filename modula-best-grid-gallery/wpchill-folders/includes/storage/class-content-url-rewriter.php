<?php
/**
 * Serve saved content with the current URLs of files the storage feature moved.
 *
 * Content keeps the URL a file had when it was written: the local uploads URL
 * of a file offloaded later, or the bucket URL of a file brought back later.
 * Those addresses are dead once the file moves. When the content is rendered,
 * each such URL (in src, srcset, href, CSS url(), over http or https) is
 * replaced with the file's current URL; the stored content is never changed,
 * so turning storage off or bringing a file back needs no migration.
 *
 * Registered whenever the library runs, as Attachment_Url_Rewriter is.
 *
 * Cost per render (ticket 25):
 * - no query on a site that never recorded a previous location, or when the
 *   content holds no absolute file URL;
 * - otherwise one lookup of the records for every URL at once
 *   (Previous_Locations::find()), and when it finds moved files, at most one
 *   query for their posts and one for their meta;
 * - the content is scanned once, in linear time, so a long run without a
 *   terminator (a base64 data: image) neither slows the render nor stops it.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Content_Url_Rewriter
 */
final class Content_Url_Rewriter {

	/**
	 * Characters that end a URL in an attribute, a srcset list and CSS url();
	 * WordPress file names never contain them. A query string or fragment stays
	 * after the URL.
	 */
	const URL_END = " \t\n\v\f\r\"'<>()\\,?#&";

	/**
	 * Characters of a file extension: 2 to 5 of them, after the last dot.
	 */
	const EXTENSION_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

	/**
	 * Suffixes WordPress gives an original it replaces (big image threshold, EXIF rotation).
	 */
	const ORIGINAL_SUFFIXES = File_Family::ORIGINAL_SUFFIXES;

	/**
	 * @return void
	 */
	public static function register() {
		if ( ! function_exists( 'add_filter' ) ) {
			return;
		}
		// After shortcodes (11, added by core earlier) and before wp_filter_content_tags (12),
		// so core builds srcset from the current URL of the image.
		add_filter( 'the_content', array( __CLASS__, 'filter_content' ), 11 );
	}

	/**
	 * @param string|mixed $content Content being rendered.
	 * @return string|mixed
	 */
	public static function filter_content( $content ) {
		if ( ! is_string( $content ) || false === strpos( $content, '//' ) ) {
			return $content;
		}

		$urls       = self::file_urls( $content );
		$references = self::references( $urls );
		if ( array() === $references ) {
			return $content;
		}

		$owners = Previous_Locations::find( array_merge( ...array_values( $references ) ) );
		if ( array() === $owners ) {
			return $content;
		}
		self::prime( array_values( array_unique( $owners ) ) );

		$replacements = array();
		foreach ( $references as $url => $locations ) {
			$current = self::current_url( $url, $locations, $owners );
			if ( '' !== $current ) {
				$replacements[ $url ] = $current;
			}
		}
		return array() === $replacements ? $content : self::replace( $content, $urls, $replacements );
	}

	/**
	 * Every absolute or protocol-relative file URL in the content: a host, a path, an extension.
	 *
	 * One pass: each run between URL_END characters is read once from its first "//", so a long
	 * run (a base64 data: image, a line of slashes) costs linear time, and no pattern can give up
	 * on the whole post. Where a URL starts and ends is what the pattern of ticket 05 matched.
	 *
	 * @param string $content Content.
	 * @return array<int, string> Byte offset => URL as written, in order.
	 */
	private static function file_urls( $content ) {
		$urls   = array();
		$length = strlen( $content );
		$at     = strpos( $content, '//' );
		while ( false !== $at ) {
			$end = $at + 2 + strcspn( $content, self::URL_END, $at + 2 );
			// A host starts after the last slash of "///": the scheme before them is not part of the URL.
			$slashes = $at;
			while ( $slashes + 2 < $end && '/' === $content[ $slashes + 2 ] ) {
				++$slashes;
			}
			$start = $slashes === $at ? self::scheme_start( $content, $at ) : $slashes;
			if ( self::is_file_location( substr( $content, $slashes + 2, $end - $slashes - 2 ) ) ) {
				$urls[ $start ] = substr( $content, $start, $end - $start );
			}
			$at = $end < $length ? strpos( $content, '//', $end ) : false;
		}
		return $urls;
	}

	/**
	 * @param string $content Content.
	 * @param int    $at      Offset of the "//" of a URL.
	 * @return int Offset of its http: or https: scheme; $at when it has none.
	 */
	private static function scheme_start( $content, $at ) {
		foreach ( array( 'https:', 'http:' ) as $scheme ) {
			$start = $at - strlen( $scheme );
			if ( $start >= 0 && substr( $content, $start, strlen( $scheme ) ) === $scheme ) {
				return $start;
			}
		}
		return $at;
	}

	/**
	 * @param string $location What follows "//": host, path and file name.
	 * @return bool Whether it names a file: a host, then a path whose last dot starts a 2 to 5 character extension.
	 */
	private static function is_file_location( $location ) {
		$path = strpos( $location, '/' );
		$dot  = strrpos( $location, '.' );
		if ( false === $path || 0 === $path || false === $dot || $dot < $path ) {
			return false;
		}
		$extension = substr( $location, $dot + 1 );
		$length    = strlen( $extension );
		return $length >= 2 && $length <= 5 && strspn( $extension, self::EXTENSION_CHARACTERS ) === $length;
	}

	/**
	 * Swap whole URLs only: a substring swap would also rewrite a.jpg inside a.jpg.webp.
	 *
	 * @param string                $content      Content.
	 * @param array<int, string>    $urls         Byte offset => URL as written (file_urls()).
	 * @param array<string, string> $replacements URL as written => current URL.
	 * @return string
	 */
	private static function replace( $content, array $urls, array $replacements ) {
		$rewritten = '';
		$copied    = 0;
		foreach ( $urls as $start => $url ) {
			if ( ! isset( $replacements[ $url ] ) ) {
				continue;
			}
			$rewritten .= substr( $content, $copied, $start - $copied ) . $replacements[ $url ];
			$copied     = $start + strlen( $url );
		}
		return $rewritten . substr( $content, $copied );
	}

	/**
	 * File URLs of the content, each with the locations a moved file could have been recorded under.
	 *
	 * @param array<int, string> $urls Byte offset => URL as written.
	 * @return array<string, string[]> URL as written => candidate locations, most specific first.
	 */
	private static function references( array $urls ) {
		$references = array();
		foreach ( array_unique( $urls ) as $url ) {
			// A local file is recorded by its uploads-relative path, a bucket object by its URL.
			$location = Previous_Locations::uploads_relative( $url );
			if ( '' === $location ) {
				$location = Previous_Locations::scheme_less( $url );
			}
			if ( '' !== $location ) {
				$references[ $url ] = self::candidates( $location );
			}
		}
		return $references;
	}

	/**
	 * The location itself, and the original's location when it names a size (-300x200)
	 * or the file WordPress replaced with a -scaled or -rotated copy.
	 *
	 * @param string $location Path or scheme-less URL of a file.
	 * @return string[]
	 */
	private static function candidates( $location ) {
		$dot        = strrpos( $location, '.' );
		$extension  = substr( $location, $dot );
		$original   = preg_replace( '/-\d+x\d+$/', '', substr( $location, 0, $dot ) );
		$candidates = array( $location, $original . $extension );
		foreach ( self::ORIGINAL_SUFFIXES as $suffix ) {
			$candidates[] = $original . $suffix . $extension;
		}
		return array_values( array_unique( $candidates ) );
	}

	/**
	 * @param string             $url       URL as written in the content.
	 * @param string[]           $locations Its candidate locations, the URL's own first.
	 * @param array<string, int> $owners    Location => attachment id that lived there.
	 * @return string The file's current URL; '' to leave the URL as written.
	 */
	private static function current_url( $url, array $locations, array $owners ) {
		foreach ( $locations as $location ) {
			if ( ! isset( $owners[ $location ] ) ) {
				continue;
			}
			$current = self::file_url( $owners[ $location ], wp_basename( $location ), rawurldecode( wp_basename( $url ) ) );
			$moved   = '' !== $current && Previous_Locations::scheme_less( $current ) !== Previous_Locations::scheme_less( $url );
			return $moved ? $current : '';
		}
		return '';
	}

	/**
	 * Current URL of the file a content URL named.
	 *
	 * @param int    $attachment_id Attachment that lived at the recorded location.
	 * @param string $previous      Basename of the original at that location.
	 * @param string $requested     Basename the content URL names (the original, a size, the original image).
	 * @return string '' when the attachment has no URL.
	 */
	private static function file_url( $attachment_id, $previous, $requested ) {
		$file   = self::current_file( $attachment_id, $previous, $requested );
		$stored = Attachment_Url_Rewriter::stored_file_url( $attachment_id, $file );
		if ( null !== $stored ) {
			return false === $stored ? '' : $stored;
		}

		// A local file: next to the original, as core's image_downsize() builds a size URL.
		$original = wp_get_attachment_url( $attachment_id );
		if ( ! is_string( $original ) || '' === $original ) {
			return '';
		}
		return substr( $original, 0, strrpos( $original, '/' ) + 1 ) . $file;
	}

	/**
	 * The attachment's current file that matches the requested one: the same size
	 * under the original's current name, or the original when that size is gone
	 * (not pushed to the bucket, or not generated again).
	 *
	 * @param int    $attachment_id Attachment id.
	 * @param string $previous      Basename of the original at the recorded location.
	 * @param string $requested     Basename the content URL names.
	 * @return string Basename.
	 */
	private static function current_file( $attachment_id, $previous, $requested ) {
		$original = wp_basename( (string) get_post_meta( $attachment_id, '_wp_attached_file', true ) );
		$old_stem = File_Family::stem( $previous );
		$file     = 0 === strpos( $requested, $old_stem )
			? File_Family::stem( $original ) . substr( $requested, strlen( $old_stem ) )
			: $requested;

		return in_array( $file, self::current_files( $attachment_id, $original ), true ) ? $file : $original;
	}

	/**
	 * @param int    $attachment_id Attachment id.
	 * @param string $original      Basename of the original.
	 * @return string[] Basenames of the original, its sizes and the original image.
	 */
	private static function current_files( $attachment_id, $original ) {
		$files = array( $original );
		$meta  = wp_get_attachment_metadata( $attachment_id );
		if ( ! is_array( $meta ) ) {
			return $files;
		}
		if ( ! empty( $meta['original_image'] ) ) {
			$files[] = (string) $meta['original_image'];
		}
		foreach ( isset( $meta['sizes'] ) && is_array( $meta['sizes'] ) ? $meta['sizes'] : array() as $size ) {
			if ( is_array( $size ) && ! empty( $size['file'] ) ) {
				$files[] = (string) $size['file'];
			}
		}
		return $files;
	}

	/**
	 * Load the moved attachments and their meta in two queries, not two per image.
	 *
	 * @param int[] $attachment_ids Attachment ids.
	 * @return void
	 */
	private static function prime( array $attachment_ids ) {
		if ( function_exists( '_prime_post_caches' ) ) {
			_prime_post_caches( $attachment_ids, false, false );
		}
		if ( function_exists( 'update_meta_cache' ) ) {
			update_meta_cache( 'post', $attachment_ids );
		}
	}
}
