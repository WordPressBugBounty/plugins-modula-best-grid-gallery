<?php
/**
 * $wpdb-backed membership repository.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Memberships;

defined( 'ABSPATH' ) || exit;

/**
 * Class Wpdb_Membership_Repository
 */
final class Wpdb_Membership_Repository implements Membership_Repository {

	/**
	 * @return string
	 */
	private function table() {
		global $wpdb;
		return $wpdb->prefix . 'wpchill_folder_memberships';
	}

	/**
	 * {@inheritdoc}
	 */
	public function assign( $folder_id, $object_id, $object_type = 'attachment' ) {
		global $wpdb;
		$folder_id   = (int) $folder_id;
		$object_id   = (int) $object_id;
		$object_type = (string) $object_type;
		$folders     = $wpdb->prefix . 'wpchill_folders';
		$table       = $this->table();

		// One statement that inserts only while the folder exists: a folder
		// deleted at the same moment (its row goes before its memberships)
		// never gets a row. IGNORE: the object may already be in this folder.
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- fixed table names; one guarded write.
		$inserted = (int) $wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO {$table} ( folder_id, object_id, object_type ) SELECT id, %d, %s FROM {$folders} WHERE id = %d", $object_id, $object_type, $folder_id ) );
		$row_id   = 1 === $inserted ? (int) $wpdb->insert_id : $this->row_id( $folder_id, $object_id, $object_type );
		if ( $row_id <= 0 ) {
			// The folder is gone: the object keeps the folder it had.
			return array(
				'id'          => 0,
				'folder_id'   => $folder_id,
				'object_id'   => $object_id,
				'object_type' => $object_type,
			);
		}

		// Then every other row of the object goes. Of two assigns at once,
		// each removes only rows older than its own, so the later one wins
		// and exactly one row stays.
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- fixed table name.
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$table} WHERE object_type = %s AND object_id = %d AND id < %d", $object_type, $object_id, $row_id ) );

		return array(
			'id'          => $row_id,
			'folder_id'   => $folder_id,
			'object_id'   => $object_id,
			'object_type' => $object_type,
		);
	}

	/**
	 * {@inheritdoc}
	 */
	public function add( $folder_id, $object_id, $object_type = 'attachment' ) {
		global $wpdb;
		$folder_id   = (int) $folder_id;
		$object_id   = (int) $object_id;
		$object_type = (string) $object_type;
		$folders     = $wpdb->prefix . 'wpchill_folders';
		$table       = $this->table();

		// assign()'s guarded insert without its clean-up: the object's other rows stay.
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- fixed table names; one guarded write.
		$inserted = $wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO {$table} ( folder_id, object_id, object_type ) SELECT id, %d, %s FROM {$folders} WHERE id = %d", $object_id, $object_type, $folder_id ) );
		if ( false === $inserted ) {
			return false;
		}
		return 1 === (int) $inserted || $this->row_id( $folder_id, $object_id, $object_type ) > 0;
	}

	/**
	 * @param int    $folder_id   Folder id.
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return int The membership row of the object in that folder, or 0.
	 */
	private function row_id( $folder_id, $object_id, $object_type ) {
		global $wpdb;
		$table = $this->table();
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- fixed table name; read after a write, not cached.
		return (int) $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$table} WHERE folder_id = %d AND object_type = %s AND object_id = %d", $folder_id, $object_type, $object_id ) );
	}

	/**
	 * @param int    $folder_id   Folder id.
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return array
	 */
	private function insert_row( $folder_id, $object_id, $object_type ) {
		global $wpdb;

		$wpdb->insert(
			$this->table(),
			array(
				'folder_id'   => (int) $folder_id,
				'object_id'   => (int) $object_id,
				'object_type' => (string) $object_type,
			),
			array( '%d', '%d', '%s' )
		);

		return array(
			'id'          => (int) $wpdb->insert_id,
			'folder_id'   => (int) $folder_id,
			'object_id'   => (int) $object_id,
			'object_type' => (string) $object_type,
		);
	}

	/**
	 * {@inheritdoc}
	 */
	public function clear_for_object( $object_id, $object_type = 'attachment' ) {
		global $wpdb;
		$result = $wpdb->delete(
			$this->table(),
			array(
				'object_id'   => (int) $object_id,
				'object_type' => (string) $object_type,
			),
			array( '%d', '%s' )
		);
		return false === $result ? 0 : (int) $result;
	}

	/**
	 * {@inheritdoc}
	 */
	public function clear_for_folder( $folder_id ) {
		global $wpdb;
		$result = $wpdb->delete(
			$this->table(),
			array( 'folder_id' => (int) $folder_id ),
			array( '%d' )
		);
		return false === $result ? 0 : (int) $result;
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
	public function folder_for_object( $object_id, $object_type = 'attachment' ) {
		global $wpdb;
		$folder_id = $wpdb->get_var(
			$wpdb->prepare(
				// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- table name is fixed prefix + constant.
				'SELECT folder_id FROM ' . $this->table() . ' WHERE object_id = %d AND object_type = %s ORDER BY id ASC LIMIT 1',
				(int) $object_id,
				(string) $object_type
			)
		);
		return null === $folder_id ? null : (int) $folder_id;
	}

	/**
	 * {@inheritdoc}
	 */
	public function object_ids_in_folder( $folder_id, $object_type = 'attachment' ) {
		global $wpdb;
		$rows = $wpdb->get_col(
			$wpdb->prepare(
				// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- table name is fixed prefix + constant.
				'SELECT object_id FROM ' . $this->table() . ' WHERE folder_id = %d AND object_type = %s ORDER BY object_id ASC',
				(int) $folder_id,
				(string) $object_type
			)
		);
		if ( ! is_array( $rows ) ) {
			return array();
		}
		return array_map( 'intval', $rows );
	}

	/**
	 * {@inheritdoc}
	 */
	public function folder_ids_for_objects( array $object_ids, $object_type = 'attachment' ) {
		$rows = $this->rows_where_in( 'object_id', $object_ids, $object_type, 'id ASC' );
		$map  = array();
		foreach ( $rows as $row ) {
			$object_id = (int) $row['object_id'];
			$folder_id = (int) $row['folder_id'];
			if ( ! isset( $map[ $object_id ] ) || ! in_array( $folder_id, $map[ $object_id ], true ) ) {
				$map[ $object_id ][] = $folder_id;
			}
		}
		return $map;
	}

	/**
	 * {@inheritdoc}
	 */
	public function object_ids_in_folders( array $folder_ids, $object_type = 'attachment' ) {
		$found = array();
		foreach ( $this->rows_where_in( 'folder_id', $folder_ids, $object_type, 'object_id ASC' ) as $row ) {
			$found[ (int) $row['folder_id'] ][] = (int) $row['object_id'];
		}
		$map = array();
		foreach ( array_map( 'intval', $folder_ids ) as $folder_id ) {
			if ( isset( $found[ $folder_id ] ) ) {
				$map[ $folder_id ] = $found[ $folder_id ];
			}
		}
		return $map;
	}

	/**
	 * Membership rows whose column is one of the given ids, in one query.
	 *
	 * @param string $column      `object_id` or `folder_id` (fixed by the callers, never input).
	 * @param int[]  $ids         Ids; non-positive ones are ignored.
	 * @param string $object_type Object type.
	 * @param string $order       ORDER BY clause (fixed by the callers).
	 * @return array[] `{ object_id, folder_id }` rows.
	 */
	private function rows_where_in( $column, array $ids, $object_type, $order ) {
		$positive = array();
		foreach ( $ids as $id ) {
			$id = (int) $id;
			if ( $id > 0 ) {
				$positive[ $id ] = $id;
			}
		}
		if ( array() === $positive ) {
			return array();
		}
		$ids = array_values( $positive );

		global $wpdb;
		$placeholders = implode( ', ', array_fill( 0, count( $ids ), '%d' ) );
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table, column and order are fixed; values are placeholders.
				'SELECT object_id, folder_id FROM ' . $this->table() . " WHERE object_type = %s AND {$column} IN ({$placeholders}) ORDER BY {$order}",
				array_merge( array( (string) $object_type ), $ids )
			),
			ARRAY_A
		);
		return is_array( $rows ) ? $rows : array();
	}

	/**
	 * {@inheritdoc}
	 */
	public function folder_map_for_type( $object_type = 'attachment' ) {
		global $wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- table name is fixed prefix + constant.
				'SELECT object_id, folder_id FROM ' . $this->table() . ' WHERE object_type = %s ORDER BY id ASC',
				(string) $object_type
			),
			ARRAY_A
		);
		if ( ! is_array( $rows ) ) {
			return array();
		}
		$map = array();
		foreach ( $rows as $row ) {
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
		global $wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- table name is fixed prefix + constant.
				'SELECT folder_id, COUNT(*) AS object_count FROM ' . $this->table() . ' WHERE object_type = %s GROUP BY folder_id',
				(string) $object_type
			),
			ARRAY_A
		);
		if ( ! is_array( $rows ) ) {
			return array();
		}
		$counts = array();
		foreach ( $rows as $row ) {
			$counts[ (int) $row['folder_id'] ] = (int) $row['object_count'];
		}
		return $counts;
	}
}
