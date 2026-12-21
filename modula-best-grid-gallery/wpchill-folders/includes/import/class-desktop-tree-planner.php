<?php
/**
 * Build a media-folder plan from desktop relative paths (webkitRelativePath).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Class Desktop_Tree_Planner
 */
final class Desktop_Tree_Planner {

	/**
	 * @param string[] $relative_paths Paths like Photos/Vacation/a.jpg.
	 * @return array{folders: array<int, array{path:string,name:string,parent_path:string}>, files: array<int, array{relative_path:string,folder_path:string,filename:string}>}
	 */
	public static function plan( array $relative_paths ) {
		$folder_paths = array();
		$files        = array();

		foreach ( $relative_paths as $raw ) {
			$path = self::normalize_relative_path( $raw );
			if ( '' === $path ) {
				continue;
			}

			$parts = explode( '/', $path );
			$file  = array_pop( $parts );
			if ( '' === $file || null === $file ) {
				continue;
			}

			$folder_path = implode( '/', $parts );
			$files[]     = array(
				'relative_path' => $path,
				'folder_path'   => $folder_path,
				'filename'      => $file,
			);

			$accum = '';
			foreach ( $parts as $segment ) {
				if ( '' === $segment ) {
					continue;
				}
				$parent = $accum;
				$accum  = '' === $accum ? $segment : $accum . '/' . $segment;
				$folder_paths[ $accum ] = array(
					'path'        => $accum,
					'name'        => $segment,
					'parent_path' => $parent,
				);
			}
		}

		$folders = array_values( $folder_paths );
		usort(
			$folders,
			static function ( $a, $b ) {
				$da = substr_count( $a['path'], '/' );
				$db = substr_count( $b['path'], '/' );
				if ( $da === $db ) {
					return strcmp( $a['path'], $b['path'] );
				}
				return $da <=> $db;
			}
		);

		return array(
			'folders' => $folders,
			'files'   => $files,
		);
	}

	/**
	 * @param mixed $raw Raw path.
	 * @return string
	 */
	private static function normalize_relative_path( $raw ) {
		$path = str_replace( '\\', '/', (string) $raw );
		$path = trim( $path );
		$path = trim( $path, '/' );
		if ( '' === $path || false !== strpos( $path, '..' ) ) {
			return '';
		}
		return $path;
	}
}
