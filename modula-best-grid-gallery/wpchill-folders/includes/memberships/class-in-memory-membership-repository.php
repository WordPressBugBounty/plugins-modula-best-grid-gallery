<?php
/**
 * In-memory membership repository (tests / no $wpdb).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Memberships;

defined( 'ABSPATH' ) || exit;

/**
 * Class In_Memory_Membership_Repository
 */
final class In_Memory_Membership_Repository implements Membership_Repository {

	/**
	 * @var array<int, array>
	 */
	private $rows = array();

	/**
	 * @var int
	 */
	private $next_id = 1;

	/**
	 * {@inheritdoc}
	 */
	public function assign( $folder_id, $object_id, $object_type = 'attachment' ) {
		$this->clear_for_object( $object_id, $object_type );
		return $this->insert_row( (int) $folder_id, (int) $object_id, (string) $object_type );
	}

	/**
	 * {@inheritdoc} This store knows no folders: every folder exists.
	 */
	public function add( $folder_id, $object_id, $object_type = 'attachment' ) {
		if ( ! in_array( (int) $object_id, $this->object_ids_in_folder( $folder_id, $object_type ), true ) ) {
			$this->insert_row( (int) $folder_id, (int) $object_id, (string) $object_type );
		}
		return true;
	}

	/**
	 * {@inheritdoc}
	 */
	public function copy_members( $from_folder_id, $to_folder_id, $object_type = 'attachment' ) {
		$from_folder_id = (int) $from_folder_id;
		$to_folder_id   = (int) $to_folder_id;
		$object_type    = (string) $object_type;
		if ( $from_folder_id <= 0 || $to_folder_id <= 0 || $from_folder_id === $to_folder_id ) {
			return 0;
		}

		$already = array_fill_keys( $this->object_ids_in_folder( $to_folder_id, $object_type ), true );
		$copied  = 0;
		foreach ( $this->object_ids_in_folder( $from_folder_id, $object_type ) as $object_id ) {
			if ( isset( $already[ $object_id ] ) ) {
				continue;
			}
			$this->insert_row( $to_folder_id, (int) $object_id, $object_type );
			++$copied;
		}
		return $copied;
	}

	/**
	 * {@inheritdoc}
	 */
	public function clear_for_object( $object_id, $object_type = 'attachment' ) {
		$object_id   = (int) $object_id;
		$object_type = (string) $object_type;
		$removed     = 0;
		foreach ( $this->rows as $id => $row ) {
			if ( (int) $row['object_id'] === $object_id && $row['object_type'] === $object_type ) {
				unset( $this->rows[ $id ] );
				++$removed;
			}
		}
		return $removed;
	}

	/**
	 * {@inheritdoc}
	 */
	public function clear_for_folder( $folder_id ) {
		$folder_id = (int) $folder_id;
		$removed   = 0;
		foreach ( $this->rows as $id => $row ) {
			if ( (int) $row['folder_id'] === $folder_id ) {
				unset( $this->rows[ $id ] );
				++$removed;
			}
		}
		return $removed;
	}

	/**
	 * {@inheritdoc}
	 */
	public function folder_for_object( $object_id, $object_type = 'attachment' ) {
		$row = $this->earliest_row( (int) $object_id, (string) $object_type );
		return null === $row ? null : (int) $row['folder_id'];
	}

	/**
	 * {@inheritdoc}
	 */
	public function object_ids_in_folder( $folder_id, $object_type = 'attachment' ) {
		$folder_id   = (int) $folder_id;
		$object_type = (string) $object_type;
		$ids         = array();
		foreach ( $this->rows as $row ) {
			if ( (int) $row['folder_id'] === $folder_id && $row['object_type'] === $object_type ) {
				$ids[] = (int) $row['object_id'];
			}
		}
		$ids = array_values( array_unique( $ids ) );
		sort( $ids );
		return $ids;
	}

	/**
	 * {@inheritdoc}
	 */
	public function folder_ids_for_objects( array $object_ids, $object_type = 'attachment' ) {
		$asked = array_fill_keys( array_map( 'intval', $object_ids ), true );
		$map   = array();
		foreach ( $this->ordered_rows() as $row ) {
			$object_id = (int) $row['object_id'];
			if ( $row['object_type'] !== (string) $object_type || ! isset( $asked[ $object_id ] ) ) {
				continue;
			}
			$map[ $object_id ][] = (int) $row['folder_id'];
		}
		return array_map( 'array_values', array_map( 'array_unique', $map ) );
	}

	/**
	 * {@inheritdoc}
	 */
	public function object_ids_in_folders( array $folder_ids, $object_type = 'attachment' ) {
		$map = array();
		foreach ( array_unique( array_map( 'intval', $folder_ids ) ) as $folder_id ) {
			$ids = $folder_id > 0 ? $this->object_ids_in_folder( $folder_id, $object_type ) : array();
			if ( array() !== $ids ) {
				$map[ $folder_id ] = $ids;
			}
		}
		return $map;
	}

	/**
	 * {@inheritdoc}
	 */
	public function folder_map_for_type( $object_type = 'attachment' ) {
		$map = array();
		foreach ( $this->ordered_rows() as $row ) {
			if ( $row['object_type'] !== (string) $object_type ) {
				continue;
			}
			$object_id = (int) $row['object_id'];
			if ( ! isset( $map[ $object_id ] ) ) {
				$map[ $object_id ] = (int) $row['folder_id'];
			}
		}
		return $map;
	}

	/**
	 * {@inheritdoc}
	 */
	public function counts_by_folder( $object_type = 'attachment' ) {
		$counts = array();
		foreach ( $this->rows as $row ) {
			if ( $row['object_type'] !== (string) $object_type ) {
				continue;
			}
			$folder_id = (int) $row['folder_id'];
			if ( ! isset( $counts[ $folder_id ] ) ) {
				$counts[ $folder_id ] = 0;
			}
			++$counts[ $folder_id ];
		}
		return $counts;
	}

	/**
	 * @param int    $folder_id   Folder id.
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return array
	 */
	private function insert_row( $folder_id, $object_id, $object_type ) {
		$id                 = $this->next_id++;
		$this->rows[ $id ]  = array(
			'id'          => $id,
			'folder_id'   => (int) $folder_id,
			'object_id'   => (int) $object_id,
			'object_type' => (string) $object_type,
		);
		return $this->rows[ $id ];
	}

	/**
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return array|null
	 */
	private function earliest_row( $object_id, $object_type ) {
		$found = null;
		foreach ( $this->ordered_rows() as $row ) {
			if ( (int) $row['object_id'] === $object_id && $row['object_type'] === $object_type ) {
				$found = $row;
				break;
			}
		}
		return $found;
	}

	/**
	 * @return array[]
	 */
	private function ordered_rows() {
		$rows = array_values( $this->rows );
		usort(
			$rows,
			static function ( $a, $b ) {
				return ( (int) $a['id'] ) <=> ( (int) $b['id'] );
			}
		);
		return $rows;
	}
}
