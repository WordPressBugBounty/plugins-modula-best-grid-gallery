<?php
// Exit if accessed directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Folder import path authorization: resolve uploads paths to attachments and apply caps.
 *
 * @since 3.0.3
 */
class Modula_Folder_Import_Path {

	const ERROR_CODE     = 'modula_cannot_import_file';
	const STAGING_SUBDIR = 'modula_folder_import';

	/**
	 * User meta holding the ZIP extraction directories the user's own unzip created:
	 * array<string, int> of realpath => expiry timestamp.
	 */
	const ZIP_DIRS_META = 'modula_zip_import_dirs';

	/** How long an extraction directory stays importable (one day, in seconds). */
	const ZIP_DIR_TTL = 86400;

	/** Most extraction directories kept per user; the oldest are dropped first. */
	const ZIP_DIRS_MAX = 20;

	/** Formats an optimizer writes next to an image (`photo.jpg.webp`, `photo.webp`). */
	const SIBLING_EXTENSIONS = array( 'webp', 'avif' );

	/** A Modula crop suffix as recorded in `image_meta.resized_images` (`1024x768_c`, `640x480_wp`). */
	const CROP_SUFFIX_PATTERN = '/^[0-9]+x[0-9]+(?:_[a-z]+)*$/D';

	/**
	 * Whether a source may be imported or deleted: under uploads and under one of the
	 * roots the request may read from (the browse root, the user's own ZIP extraction dirs).
	 *
	 * @param string   $real_path         Absolute, realpath'd source.
	 * @param string   $uploads_base_real Absolute, realpath'd uploads basedir.
	 * @param string[] $allowed_roots     Absolute, realpath'd roots.
	 * @return bool
	 */
	public static function is_allowed_source( $real_path, $uploads_base_real, $allowed_roots ) {
		if ( ! self::is_path_under_root( $real_path, $uploads_base_real ) ) {
			return false;
		}
		foreach ( (array) $allowed_roots as $root ) {
			if ( self::is_path_under_root( $real_path, $root ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The unexpired ZIP extraction records, malformed entries dropped.
	 *
	 * @param mixed $records Stored ZIP_DIRS_META value.
	 * @param int   $now     Current timestamp.
	 * @return array<string, int> Realpath => expiry.
	 */
	public static function unexpired_zip_dirs( $records, $now ) {
		$dirs = array();
		if ( ! is_array( $records ) ) {
			return $dirs;
		}
		foreach ( $records as $dir => $expires ) {
			if ( is_string( $dir ) && '' !== $dir && is_int( $expires ) && $expires > $now ) {
				$dirs[ $dir ] = $expires;
			}
		}
		return $dirs;
	}

	/**
	 * Add an extraction directory to the records, pruning expired ones and keeping the newest ZIP_DIRS_MAX.
	 *
	 * @param mixed  $records Stored ZIP_DIRS_META value.
	 * @param string $dir     Realpath of the new extraction directory.
	 * @param int    $now     Current timestamp.
	 * @return array<string, int> Realpath => expiry.
	 */
	public static function record_zip_dir( $records, $dir, $now ) {
		$dirs = self::unexpired_zip_dirs( $records, $now );
		unset( $dirs[ $dir ] );
		$dirs[ $dir ] = $now + self::ZIP_DIR_TTL;
		return array_slice( $dirs, -self::ZIP_DIRS_MAX, null, true );
	}

	/**
	 * Default folder import browse root: staging subdirectory under uploads (filter-overridable at the call site).
	 *
	 * @param string $uploads_basedir wp_upload_dir()['basedir'].
	 * @return string
	 */
	public static function default_browse_root( $uploads_basedir ) {
		$uploads_basedir = rtrim( str_replace( '\\', '/', (string) $uploads_basedir ), '/' );
		if ( '' === $uploads_basedir ) {
			return '';
		}
		return $uploads_basedir . '/' . self::STAGING_SUBDIR;
	}

	/**
	 * Whether $real_path is the root or a descendant (not a prefix-sibling).
	 *
	 * @param string $real_path Absolute path.
	 * @param string $root_real Absolute root.
	 * @return bool
	 */
	public static function is_path_under_root( $real_path, $root_real ) {
		$path = rtrim( str_replace( '\\', '/', (string) $real_path ), '/' );
		$root = rtrim( str_replace( '\\', '/', (string) $root_real ), '/' );
		if ( '' === $path || '' === $root ) {
			return false;
		}
		return $path === $root || 0 === strpos( $path, $root . '/' );
	}

	/**
	 * Uploads-relative form of a realpath, or empty when the file is not under basedir.
	 *
	 * @param string $real_path          Absolute file path.
	 * @param string $uploads_base_real  Absolute uploads basedir.
	 * @return string
	 */
	public static function uploads_relative_from_real( $real_path, $uploads_base_real ) {
		if ( ! self::is_path_under_root( $real_path, $uploads_base_real ) ) {
			return '';
		}
		$path = rtrim( str_replace( '\\', '/', (string) $real_path ), '/' );
		$base = rtrim( str_replace( '\\', '/', (string) $uploads_base_real ), '/' );
		if ( $path === $base ) {
			return '';
		}
		return ltrim( substr( $path, strlen( $base ) ), '/' );
	}

	/**
	 * Whether a resolved browse file should appear in listing/check results.
	 *
	 * @param int|string|null $resolved         Attachment ID, null orphan, or 'ambiguous'.
	 * @param callable        $current_user_can Signature: ( string $cap, int $id ): bool.
	 * @return bool
	 */
	public static function is_browse_file_visible( $resolved, $current_user_can ) {
		if ( 'ambiguous' === $resolved ) {
			return false;
		}
		if ( null === $resolved || '' === $resolved ) {
			return true;
		}
		$id = (int) $resolved;
		if ( $id < 1 ) {
			return true;
		}
		return (bool) call_user_func( $current_user_can, 'edit_post', $id );
	}

	/**
	 * Owned uploads-relative paths for an attachment (primary, original_image, intermediate sizes).
	 *
	 * @param string               $attached_file _wp_attached_file relative path.
	 * @param array<string, mixed> $metadata      Attachment metadata from wp_get_attachment_metadata().
	 * @return string[]
	 */
	public static function owned_uploads_relatives( $attached_file, $metadata ) {
		$attached_file = self::normalize_uploads_relative( $attached_file );
		$files         = array();
		if ( '' !== $attached_file ) {
			$files[] = $attached_file;
		}
		$dir = dirname( $attached_file );
		if ( '.' === $dir ) {
			$dir = '';
		}
		if ( ! is_array( $metadata ) ) {
			return $files;
		}
		if ( ! empty( $metadata['file'] ) && is_string( $metadata['file'] ) ) {
			$files[] = self::normalize_uploads_relative( $metadata['file'] );
		}
		if ( ! empty( $metadata['original_image'] ) && is_string( $metadata['original_image'] ) ) {
			$basename = basename( $metadata['original_image'] );
			$files[]  = '' === $dir ? $basename : $dir . '/' . $basename;
		}
		if ( ! empty( $metadata['sizes'] ) && is_array( $metadata['sizes'] ) ) {
			foreach ( $metadata['sizes'] as $size ) {
				if ( empty( $size['file'] ) || ! is_string( $size['file'] ) ) {
					continue;
				}
				$basename = basename( $size['file'] );
				$files[]  = '' === $dir ? $basename : $dir . '/' . $basename;
			}
		}
		$files = array_values( array_unique( array_filter( $files ) ) );
		return $files;
	}

	/**
	 * Match an uploads-relative path to attachment IDs that own it (primary file, original, or size).
	 *
	 * @param string              $uploads_relative Uploads-relative path (e.g. 2024/01/admin-150x150.jpg).
	 * @param array<int, string[]> $owned_files_by_id Map of attachment ID => owned relative paths.
	 * @return int|string|null Attachment ID, 'ambiguous', or null when no owner (orphan).
	 */
	public static function resolve_attachment_id( $uploads_relative, $owned_files_by_id ) {
		$target = self::normalize_uploads_relative( $uploads_relative );
		if ( '' === $target || ! is_array( $owned_files_by_id ) ) {
			return null;
		}
		$matches = array();
		foreach ( $owned_files_by_id as $id => $files ) {
			if ( ! is_array( $files ) ) {
				continue;
			}
			foreach ( $files as $file ) {
				if ( $target === self::normalize_uploads_relative( $file ) ) {
					$matches[] = (int) $id;
					break;
				}
			}
		}
		$matches = array_values( array_unique( $matches ) );
		if ( array() === $matches ) {
			return null;
		}
		if ( 1 === count( $matches ) ) {
			return $matches[0];
		}
		return 'ambiguous';
	}

	/**
	 * Files derived from an attachment that WordPress does not catalog: its Modula crops and
	 * the sibling formats of every owned file and crop (`x.jpg.webp`, `x.webp`). Same directory only.
	 *
	 * @param string[] $owned          Owned uploads-relative paths (owned_uploads_relatives()).
	 * @param string[] $crop_relatives Uploads-relative crop paths of the attachment.
	 * @return string[] Derived paths, none of them in $owned.
	 */
	public static function derived_uploads_relatives( $owned, $crop_relatives ) {
		$owned   = array_map( array( __CLASS__, 'normalize_uploads_relative' ), (array) $owned );
		$sources = array_merge( $owned, array_map( array( __CLASS__, 'normalize_uploads_relative' ), (array) $crop_relatives ) );
		$derived = $sources;
		foreach ( $sources as $file ) {
			$extension = strtolower( pathinfo( $file, PATHINFO_EXTENSION ) );
			$stem      = self::strip_extension( $file );
			foreach ( array_diff( self::SIBLING_EXTENSIONS, array( $extension ) ) as $sibling ) {
				$derived[] = $file . '.' . $sibling;
				$derived[] = $stem . '.' . $sibling;
			}
		}
		return array_values( array_diff( array_unique( array_filter( $derived ) ), $owned ) );
	}

	/**
	 * Uploads-relative stems (no extension) of the files this path may derive from:
	 * itself, without a sibling-format extension, without a crop or size suffix, and the
	 * `-scaled` / `-rotated` file WordPress attaches in place of a big original.
	 *
	 * @param string $uploads_relative Uploads-relative path.
	 * @return string[]
	 */
	public static function derivative_lookup_stems( $uploads_relative ) {
		$path  = self::normalize_uploads_relative( $uploads_relative );
		$stems = array( self::strip_extension( $path ) );
		if ( in_array( strtolower( pathinfo( $path, PATHINFO_EXTENSION ) ), self::SIBLING_EXTENSIONS, true ) ) {
			$stems[] = self::strip_extension( $stems[0] );
		}
		foreach ( $stems as $stem ) {
			$stems[] = (string) preg_replace( '/-[0-9]+x[0-9]+(?:_[a-z]+)*$/D', '', $stem );
		}
		foreach ( $stems as $stem ) {
			$stems[] = $stem . '-scaled';
			$stems[] = $stem . '-rotated';
		}
		return array_values( array_unique( array_filter( $stems, 'strlen' ) ) );
	}

	/**
	 * Owner of an uploads-relative path: a registered file wins; a derivative resolves to
	 * its attachment only when no attachment registers the path itself.
	 *
	 * @param string               $uploads_relative Uploads-relative path.
	 * @param array<int, string[]> $registered_by_id Attachment ID => owned_uploads_relatives().
	 * @param array<int, string[]> $derived_by_id    Attachment ID => derived_uploads_relatives().
	 * @return int|string|null Attachment ID, 'ambiguous', or null when no owner (orphan).
	 */
	public static function resolve_owner( $uploads_relative, $registered_by_id, $derived_by_id ) {
		$registered = self::resolve_attachment_id( $uploads_relative, $registered_by_id );
		if ( null !== $registered ) {
			return $registered;
		}
		return self::resolve_attachment_id( $uploads_relative, $derived_by_id );
	}

	/**
	 * @param string $path Path or file name.
	 * @return string The path without its last extension.
	 */
	private static function strip_extension( $path ) {
		$extension = pathinfo( $path, PATHINFO_EXTENSION );
		return '' === $extension ? $path : substr( $path, 0, -strlen( $extension ) - 1 );
	}

	/**
	 * @param string $path Relative or mixed-separator path.
	 * @return string
	 */
	public static function normalize_uploads_relative( $path ) {
		$path = str_replace( '\\', '/', (string) $path );
		$path = ltrim( $path, '/' );
		return $path;
	}

	/**
	 * Require edit_post to copy an attachment-mapped path; delete_post when Delete after import is requested.
	 * Orphans (null) are allowed. Ambiguous resolution is refused.
	 *
	 * @param int|string|null $resolved          Attachment ID, null orphan, or 'ambiguous'.
	 * @param bool            $delete_requested  Whether Delete after import was requested.
	 * @param callable        $current_user_can  Signature: ( string $cap, int $id ): bool.
	 * @return true|\WP_Error
	 */
	public static function authorize_import( $resolved, $delete_requested, $current_user_can ) {
		if ( null === $resolved || '' === $resolved ) {
			return true;
		}
		if ( 'ambiguous' === $resolved ) {
			return self::cannot_import_file_error();
		}
		$id = (int) $resolved;
		if ( $id < 1 ) {
			return true;
		}
		if ( ! call_user_func( $current_user_can, 'edit_post', $id ) ) {
			return self::cannot_import_file_error();
		}
		if ( $delete_requested && ! call_user_func( $current_user_can, 'delete_post', $id ) ) {
			return self::cannot_import_file_error();
		}
		return true;
	}

	/**
	 * @return \WP_Error
	 */
	public static function cannot_import_file_error() {
		return new WP_Error(
			self::ERROR_CODE,
			__( 'You cannot import this file.', 'modula-best-grid-gallery' ),
			array( 'status' => 403 )
		);
	}
}
