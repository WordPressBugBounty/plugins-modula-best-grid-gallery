<?php
/**
 * ZIP archive selection and validation for `modula/import-zip`; image staging is
 * shared with the single upload. Free since paid-code-to-pro 07 (it was Pro's
 * `Intake_Archive`).
 *
 * @package Modula
 */

namespace Modula\V2\Abilities;

defined( 'ABSPATH' ) || exit;

final class Intake_Archive {
	private const MAX_ENTRIES = 100;

	/**
	 * Stage every image of the archive in the input, or throw with the refusal code.
	 *
	 * @param array<string,mixed> $input   Validated `modula/import-zip` input.
	 * @param Intake_Files        $staging Owned staging the caller cleans up.
	 * @return array<int,array<string,mixed>> Upload-shaped staged files.
	 * @throws \InvalidArgumentException With the refusal code as its message.
	 */
	public static function prepare( array $input, Intake_Files $staging ): array {
		list( $bytes, $name ) = $staging->decode( $input );
		if ( 'zip' !== strtolower( pathinfo( $name, PATHINFO_EXTENSION ) ) || ! class_exists( '\ZipArchive' ) ) {
			throw new \InvalidArgumentException( 'zip_unavailable' );
		}
		$path = $staging->stage( $bytes, $name );
		unset( $bytes );
		$zip = new \ZipArchive();
		if ( true !== $zip->open( $path, \ZipArchive::CHECKCONS ) ) {
			throw new \InvalidArgumentException( 'invalid_archive' );
		}
		try {
			// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- ZipArchive exposes the native numFiles property.
			$count = $zip->numFiles;
			if ( $count < 1 || $count > self::MAX_ENTRIES ) {
				throw new \InvalidArgumentException( 'archive_entries_limit' );
			}
			$entries = self::entries( $zip, $count, $staging );
			$files   = array();
			foreach ( $entries['entries'] as $entry ) {
				$bytes = $zip->getFromIndex( $entry[0], Intake_Files::MAX_BYTES + 1 );
				if ( false === $bytes || strlen( $bytes ) !== $entry[2] ) {
					throw new \InvalidArgumentException( 'archive_read_failed' );
				}
				$files[] = $staging->image( $bytes, $entry[1] );
			}
			if ( is_multisite() && ( ! is_upload_space_available() || $entries['total'] > get_upload_space_available() ) ) {
				throw new \InvalidArgumentException( 'upload_quota_exceeded' );
			}
			return $files;
		} finally {
			$zip->close();
		}
	}

	/**
	 * Validate every entry before any is read: paths, links, encryption, sizes, names and types.
	 *
	 * @param \ZipArchive  $zip     Open archive.
	 * @param int          $count   Its entry count.
	 * @param Intake_Files $staging Staging, for the allowed image types.
	 * @return array{entries:array<int,array{0:int,1:string,2:int}>,total:int} Image entries (index, file name, size) and their expanded total.
	 * @throws \InvalidArgumentException With the refusal code as its message.
	 */
	private static function entries( \ZipArchive $zip, int $count, Intake_Files $staging ): array {
		$total   = 0;
		$entries = array();
		$seen    = array();
		for ( $i = 0; $i < $count; ++$i ) {
			$stat = $zip->statIndex( $i );
			if ( ! $stat ) {
				throw new \InvalidArgumentException( 'invalid_archive' );
			}
			$entry = str_replace( '\\', '/', $stat['name'] );
			if ( preg_match( '~(^/|^[a-zA-Z]:|(^|/)\.\.(/|$)|\x00)~', $entry ) ) {
				throw new \InvalidArgumentException( 'unsafe_archive_path' );
			}
			$opsys      = 0;
			$attributes = 0;
			if ( $zip->getExternalAttributesIndex( $i, $opsys, $attributes ) && 0120000 === ( ( $attributes >> 16 ) & 0170000 ) ) {
				throw new \InvalidArgumentException( 'archive_symlink' );
			}
			if ( ! empty( $stat['encryption_method'] ) ) {
				throw new \InvalidArgumentException( 'encrypted_archive' );
			}
			if ( '/' === substr( $entry, -1 ) || 0 === strpos( $entry, '__MACOSX/' ) || 0 === strpos( basename( $entry ), '._' ) ) {
				continue;
			}
			$total += $stat['size'];
			if ( $stat['size'] > Intake_Files::MAX_BYTES || $total > Intake_Executor::MAX_EXPANDED || $stat['size'] > max( 1, $stat['comp_size'] ) * 100 ) {
				throw new \InvalidArgumentException( 'archive_size_limit' );
			}
			$filename = sanitize_file_name( basename( $entry ) );
			if ( '' === $filename || isset( $seen[ $filename ] ) || empty( wp_check_filetype( $filename, $staging->allowed() )['type'] ) ) {
				throw new \InvalidArgumentException( 'invalid_archive_entry' );
			}
			$seen[ $filename ] = true;
			$entries[]         = array( $i, $filename, $stat['size'] );
		}
		if ( ! $entries ) {
			throw new \InvalidArgumentException( 'empty_archive' );
		}
		return array(
			'entries' => $entries,
			'total'   => $total,
		);
	}
}
