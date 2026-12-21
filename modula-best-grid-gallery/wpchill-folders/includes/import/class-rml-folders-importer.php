<?php
/**
 * Real Media Library → media folders (one-way read of realmedialibrary tables).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Class Rml_Folders_Importer
 */
final class Rml_Folders_Importer implements Folders_Importer {

	const FOLDERS_TABLE = 'realmedialibrary';
	const MAP_TABLE     = 'realmedialibrary_posts';

	/**
	 * @var Importer_Table_Reader
	 */
	private $tables;

	/**
	 * @param Importer_Table_Reader $tables Table reader.
	 */
	public function __construct( Importer_Table_Reader $tables ) {
		$this->tables = $tables;
	}

	/**
	 * {@inheritdoc}
	 */
	public function id() {
		return 'rml';
	}

	/**
	 * {@inheritdoc}
	 */
	public function label() {
		return 'Real Media Library';
	}

	/**
	 * {@inheritdoc}
	 */
	public function is_available() {
		return $this->tables->table_exists( self::FOLDERS_TABLE )
			&& count( $this->tables->rows( self::FOLDERS_TABLE ) ) > 0;
	}

	/**
	 * {@inheritdoc}
	 */
	public function preview() {
		return $this->present_preview( $this->snapshot() );
	}

	/**
	 * {@inheritdoc}
	 */
	public function snapshot() {
		$folders_raw = $this->tables->rows( self::FOLDERS_TABLE );
		$map_raw     = $this->tables->table_exists( self::MAP_TABLE ) ? $this->tables->rows( self::MAP_TABLE ) : array();

		$folders = array();
		foreach ( $folders_raw as $row ) {
			$id     = isset( $row['id'] ) ? (int) $row['id'] : 0;
			$parent = isset( $row['parent'] ) ? (int) $row['parent'] : -1;
			if ( $id <= 0 ) {
				continue;
			}
			$folders[] = array(
				'source_id'        => $id,
				'name'             => isset( $row['name'] ) ? (string) $row['name'] : '',
				'parent_source_id' => $parent > 0 ? $parent : null,
				'ord'              => isset( $row['ord'] ) ? (int) $row['ord'] : 0,
			);
		}

		usort(
			$folders,
			static function ( $a, $b ) {
				if ( $a['ord'] === $b['ord'] ) {
					return $a['source_id'] <=> $b['source_id'];
				}
				return $a['ord'] <=> $b['ord'];
			}
		);

		$memberships = array();
		$seen        = array();
		foreach ( $map_raw as $row ) {
			$is_shortcut = ! empty( $row['isShortcut'] ) || ! empty( $row['isshortcut'] );
			if ( $is_shortcut ) {
				continue;
			}
			$folder_id     = isset( $row['fid'] ) ? (int) $row['fid'] : 0;
			$attachment_id = isset( $row['attachment'] ) ? (int) $row['attachment'] : 0;
			if ( $folder_id <= 0 || $attachment_id <= 0 || isset( $seen[ $attachment_id ] ) ) {
				continue;
			}
			$seen[ $attachment_id ] = true;
			$memberships[]          = array(
				'object_id'        => $attachment_id,
				'source_folder_id' => $folder_id,
			);
		}

		$clean = array();
		foreach ( $folders as $folder ) {
			unset( $folder['ord'] );
			$clean[] = $folder;
		}

		return array(
			'folders'     => $clean,
			'memberships' => $memberships,
		);
	}

	/**
	 * @param array $snap Snapshot.
	 * @return array
	 */
	private function present_preview( array $snap ) {
		$counts = array();
		foreach ( $snap['memberships'] as $row ) {
			$fid = (int) $row['source_folder_id'];
			if ( ! isset( $counts[ $fid ] ) ) {
				$counts[ $fid ] = 0;
			}
			++$counts[ $fid ];
		}

		$folders = array();
		foreach ( $snap['folders'] as $folder ) {
			$folders[] = array(
				'source_id'        => (int) $folder['source_id'],
				'name'             => (string) $folder['name'],
				'parent_source_id' => $folder['parent_source_id'],
				'member_count'     => isset( $counts[ (int) $folder['source_id'] ] ) ? (int) $counts[ (int) $folder['source_id'] ] : 0,
			);
		}

		return array(
			'id'               => $this->id(),
			'label'            => $this->label(),
			'available'        => $this->is_available(),
			'folder_count'     => count( $folders ),
			'membership_count' => count( $snap['memberships'] ),
			'folders'          => $folders,
		);
	}
}
