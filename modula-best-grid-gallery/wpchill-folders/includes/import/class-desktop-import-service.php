<?php
/**
 * Apply a desktop folder plan into media folders.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

use WPChill\Folders\Folders\Folder_Service;

defined( 'ABSPATH' ) || exit;

/**
 * Class Desktop_Import_Service
 */
final class Desktop_Import_Service {

	/**
	 * @var Folder_Service
	 */
	private $folders;

	/**
	 * @param Folder_Service $folders Folder service.
	 */
	public function __construct( Folder_Service $folders ) {
		$this->folders = $folders;
	}

	/**
	 * Create media folders from a planner result.
	 *
	 * @param array    $plan            Planner output.
	 * @param int|null $root_parent_id  Optional parent for top-level desktop folders.
	 * @return array{path_map: array<string,int>, created: int}|\WP_Error|array{code:string,message:string}
	 */
	public function apply_folder_plan( array $plan, $root_parent_id = null ) {
		$path_map = array();
		$created  = 0;
		$folders  = isset( $plan['folders'] ) && is_array( $plan['folders'] ) ? $plan['folders'] : array();

		foreach ( $folders as $row ) {
			$path        = isset( $row['path'] ) ? (string) $row['path'] : '';
			$name        = isset( $row['name'] ) ? (string) $row['name'] : '';
			$parent_path = isset( $row['parent_path'] ) ? (string) $row['parent_path'] : '';

			if ( '' === $path || '' === $name ) {
				continue;
			}

			if ( '' === $parent_path ) {
				$parent_id = null === $root_parent_id || 0 === (int) $root_parent_id ? null : (int) $root_parent_id;
			} elseif ( isset( $path_map[ $parent_path ] ) ) {
				$parent_id = (int) $path_map[ $parent_path ];
			} else {
				return $this->error( 'wpchill_folders_desktop_parent_missing', 'Parent media folder missing for desktop import.' );
			}

			$result = $this->folders->create(
				array(
					'name'      => $name,
					'parent_id' => $parent_id,
				)
			);

			if ( $this->is_error( $result ) ) {
				return $result;
			}

			$path_map[ $path ] = (int) $result['id'];
			++$created;
		}

		return array(
			'path_map' => $path_map,
			'created'  => $created,
		);
	}

	/**
	 * Resolve folder id for a planned file's folder_path.
	 *
	 * @param array  $path_map    path → folder id.
	 * @param string $folder_path Planner folder_path (empty = root of drop).
	 * @return int|null
	 */
	public static function folder_id_for_file( array $path_map, $folder_path ) {
		$folder_path = (string) $folder_path;
		if ( '' === $folder_path ) {
			return null;
		}
		return isset( $path_map[ $folder_path ] ) ? (int) $path_map[ $folder_path ] : null;
	}

	/**
	 * @param mixed $value Value.
	 * @return bool
	 */
	private function is_error( $value ) {
		if ( is_object( $value ) && is_a( $value, 'WP_Error' ) ) {
			return true;
		}
		return is_array( $value ) && isset( $value['code'], $value['message'] );
	}

	/**
	 * @param string $code    Code.
	 * @param string $message Message.
	 * @param int    $status  HTTP status.
	 * @return array{code:string,message:string,data:array{status:int}}
	 */
	private function error( $code, $message, $status = 400 ) {
		if ( class_exists( 'WP_Error' ) ) {
			return new \WP_Error( $code, $message, array( 'status' => $status ) );
		}
		return array(
			'code'    => $code,
			'message' => $message,
			'data'    => array( 'status' => $status ),
		);
	}
}
