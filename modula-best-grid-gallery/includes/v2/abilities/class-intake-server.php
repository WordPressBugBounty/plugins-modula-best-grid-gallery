<?php
/**
 * Authorized server-folder browsing, selection and source revalidation for
 * `modula/browse-server-folder` and `modula/import-server-files`. Free since
 * paid-code-to-pro 07 (it was Pro's `Intake_Server`).
 *
 * @package Modula
 */

namespace Modula\V2\Abilities;

defined( 'ABSPATH' ) || exit;

final class Intake_Server {
	/**
	 * Copy bounded server bytes into owned staging; never move the original source.
	 *
	 * @param Intake_Files $staging Owned staging.
	 * @param string       $path    Resolved source path.
	 * @param string       $name    Sanitized file name.
	 * @return array<string,mixed> Upload-shaped staged file.
	 * @throws \InvalidArgumentException With the refusal code as its message.
	 */
	private static function stage_source( Intake_Files $staging, string $path, string $name ): array {
		// Intake_Files loads the core file helpers it needs (wp_tempnam()); the
		// import itself goes through Intake_Attachment's sideload, as for a ZIP.
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Bounded local source, never a remote URL.
		$bytes = file_get_contents( $path, false, null, 0, Intake_Files::MAX_BYTES + 1 );
		if ( false === $bytes ) {
			throw new \InvalidArgumentException( 'source_unreadable' );
		}
		return $staging->image( $bytes, $name );
	}

	/**
	 * @param string $root     Folder import root.
	 * @param string $relative Root-relative path.
	 * @return string The real path, under the root, with no link on the way.
	 * @throws \InvalidArgumentException With the refusal code as its message.
	 */
	private static function resolve( string $root, string $relative ): string {
		if ( preg_match( '~[\\\\\x00-\x1f:]|(^/)|(^|/)\.\.?(/|$)|//~', $relative ) ) {
			throw new \InvalidArgumentException( 'invalid_source_path' );
		}
		$path = $root;
		foreach ( array_filter( explode( '/', $relative ), 'strlen' ) as $part ) {
			$path .= '/' . $part;
			if ( is_link( $path ) ) {
				throw new \InvalidArgumentException( 'source_symlink' );
			}
		}
		$real = realpath( $path );
		if ( ! $real || ! is_readable( $real ) || ! \Modula_Folder_Import_Path::is_path_under_root( $real, $root ) ) {
			throw new \InvalidArgumentException( 'invalid_source_path' );
		}
		return $real;
	}

	/**
	 * @param string $path   Resolved source path.
	 * @param bool   $delete Whether the import would remove the source.
	 * @return int The attachment that owns the file, 0 for none.
	 * @throws \InvalidArgumentException With the refusal code as its message.
	 */
	private static function authorize( string $path, bool $delete ): int {
		$owner = Server_Import::uploader()->resolve_folder_import_attachment( $path );
		if ( is_wp_error( \Modula_Folder_Import_Path::authorize_import( $owner, $delete, 'current_user_can' ) ) ) {
			throw new \InvalidArgumentException( 'source_permission_denied' );
		}
		// Removing a registered original or derivative leaves a broken Media Library object.
		// Its guarded attachment lifecycle, not folder intake, owns those shared bytes.
		if ( $delete && $owner ) {
			throw new \InvalidArgumentException( 'registered_source_preserved' );
		}
		return (int) $owner;
	}

	/**
	 * `modula/browse-server-folder`: one page of the authorized direct children of a folder.
	 *
	 * @param array<string,mixed> $input Validated input.
	 * @return array<string,mixed>|\WP_Error
	 */
	public static function browse( array $input ) {
		if ( ! Server_Import::can_import() ) {
			return new \WP_Error( 'modula_forbidden', 'Current Folder import permissions are required.' );
		}
		$blockers = Availability::blockers( Server_Import::BROWSE );
		if ( $blockers ) {
			return Intake_Explanation::rejected( Server_Import::BROWSE, $input, $blockers );
		}
		try {
			$root     = Server_Import::root();
			$identity = Server_Import::identity( $root );
			if ( isset( $input['root'] ) && ! hash_equals( $identity, $input['root'] ) ) {
				throw new \InvalidArgumentException( 'root_changed' );
			}
			$relative = $input['path'] ?? '';
			$path     = self::resolve( $root, $relative );
			if ( ! is_dir( $path ) ) {
				throw new \InvalidArgumentException( 'invalid_source_path' );
			}
			$entries = self::visible_entries( $root, $relative, $path );
			usort(
				$entries,
				static function ( $a, $b ) {
					return strcmp( $a['path'], $b['path'] );
				}
			);
			$page = $input['page'] ?? 1;
			$size = $input['per_page'] ?? 20;
			return array(
				'schema_version' => Contract::VERSION,
				'root'           => $identity,
				'path'           => $relative,
				'page'           => $page,
				'total'          => count( $entries ),
				'entries'        => array_slice( $entries, ( $page - 1 ) * $size, $size ),
			);
		} catch ( \InvalidArgumentException $error ) {
			return new \WP_Error( $error->getMessage(), 'Folder selection is unavailable or not authorized.' );
		} catch ( \Throwable $error ) {
			return new \WP_Error( 'browse_unavailable', 'Folder inspection could not be completed.' );
		}
	}

	/**
	 * Bound the directory walk and expose only authorized direct children.
	 *
	 * @param string $root     Folder import root.
	 * @param string $relative Root-relative folder.
	 * @param string $path     Its resolved path.
	 * @return array<int,array{path:string,kind:string,size:int}>
	 * @throws \InvalidArgumentException When the folder holds more than 10000 entries.
	 */
	private static function visible_entries( string $root, string $relative, string $path ): array {
		$entries = array();
		$count   = 0;
		$allowed = Server_Import::uploader()->define_allowed_mime_types();
		foreach ( new \DirectoryIterator( $path ) as $entry ) {
			if ( ++$count > 10002 ) {
				throw new \InvalidArgumentException( 'directory_limit' );
			}
			if ( $entry->isDot() || $entry->isLink() ) {
				continue;
			}
			$name    = ( '' === $relative ? '' : rtrim( $relative, '/' ) . '/' ) . $entry->getFilename();
			$visible = self::visible_entry( $root, $name, $allowed );
			if ( null !== $visible ) {
				$entries[] = $visible;
			}
		}
		return $entries;
	}

	/**
	 * A rejected child is omitted; a directory-level failure remains an explicit error.
	 *
	 * @param string               $root     Folder import root.
	 * @param string               $relative Root-relative child.
	 * @param array<string,string> $allowed  Allowed image MIME types.
	 * @return array{path:string,kind:string,size:int}|null
	 */
	private static function visible_entry( string $root, string $relative, array $allowed ): ?array {
		try {
			$resolved = self::resolve( $root, $relative );
			if ( is_dir( $resolved ) ) {
				return array(
					'path' => $relative,
					'kind' => 'directory',
					'size' => 0,
				);
			}
			if ( ! is_file( $resolved ) || empty( wp_check_filetype( wp_basename( $relative ), $allowed )['type'] ) ) {
				return null;
			}
			self::authorize( $resolved, false );
			$size = filesize( $resolved );
			if ( false === $size ) {
				throw new \InvalidArgumentException( 'source_unreadable' );
			}
			return array(
				'path' => $relative,
				'kind' => 'file',
				'size' => $size,
			);
		} catch ( \InvalidArgumentException $error ) {
			return null;
		}
	}

	/**
	 * Stage every selected file, with what revalidation needs before each effect.
	 *
	 * @param array<string,mixed> $input   Validated `modula/import-server-files` input.
	 * @param Intake_Files        $staging Owned staging the caller cleans up.
	 * @return array<int,array<string,mixed>> Upload-shaped staged files with their `source`.
	 * @throws \InvalidArgumentException With the refusal code as its message.
	 */
	public static function prepare( array $input, Intake_Files $staging ): array {
		$root = Server_Import::root();
		if ( ! hash_equals( Server_Import::identity( $root ), $input['root'] ) ) {
			throw new \InvalidArgumentException( 'root_changed' );
		}
		$files = array();
		$total = 0;
		foreach ( $input['paths'] as $relative ) {
			$path = self::resolve( $root, $relative );
			if ( ! is_file( $path ) ) {
				throw new \InvalidArgumentException( 'invalid_source_file' );
			}
			$owner = self::authorize( $path, $input['delete_after_import'] );
			$size  = filesize( $path );
			if ( false === $size ) {
				throw new \InvalidArgumentException( 'source_unreadable' );
			}
			$total += $size;
			if ( $total > Intake_Executor::MAX_EXPANDED ) {
				throw new \InvalidArgumentException( 'file_size_limit' );
			}
			$file           = self::stage_source( $staging, $path, sanitize_file_name( basename( $path ) ) );
			$file['source'] = array(
				'path'   => $relative,
				'owner'  => $owner,
				'root'   => $input['root'],
				'digest' => hash_file( 'sha256', $file['tmp_name'] ),
				'stat'   => self::stat( $path ),
			);
			$files[]        = $file;
		}
		if ( is_multisite() && ( ! is_upload_space_available() || $total > get_upload_space_available() ) ) {
			throw new \InvalidArgumentException( 'upload_quota_exceeded' );
		}
		return $files;
	}

	/**
	 * @param string $path Resolved source path.
	 * @return array<int,int> Device, inode, size, mtime and ctime.
	 * @throws \InvalidArgumentException When the file cannot be read.
	 */
	private static function stat( string $path ): array {
		clearstatcache( true, $path );
		$stat = stat( $path );
		if ( false === $stat ) {
			throw new \InvalidArgumentException( 'source_unreadable' );
		}
		return array( $stat['dev'], $stat['ino'], $stat['size'], $stat['mtime'], $stat['ctime'] );
	}

	/**
	 * Recheck root, path, identity, bytes and current source permissions before each effect.
	 *
	 * @param array<string,mixed> $source The staged file's `source`.
	 * @param bool                $delete Whether the import removes the source.
	 * @return string The resolved source path.
	 * @throws \InvalidArgumentException With the refusal code as its message.
	 */
	public static function revalidate( array $source, bool $delete ): string {
		if ( ! Server_Import::can_import() ) {
			throw new \InvalidArgumentException( 'source_permission_denied' );
		}
		$root = Server_Import::root();
		if ( ! hash_equals( Server_Import::identity( $root ), $source['root'] ) ) {
			throw new \InvalidArgumentException( 'root_changed' );
		}
		$path = self::resolve( $root, $source['path'] );
		if ( ! is_file( $path ) || self::stat( $path ) !== $source['stat'] || ! hash_equals( $source['digest'], hash_file( 'sha256', $path ) ) || self::authorize( $path, $delete ) !== $source['owner'] ) {
			throw new \InvalidArgumentException( 'source_changed' );
		}
		return $path;
	}
}
