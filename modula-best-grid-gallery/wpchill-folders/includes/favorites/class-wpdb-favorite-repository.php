<?php
/**
 * wpdb favorite repository (per-site stars).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Favorites;

defined( 'ABSPATH' ) || exit;

/**
 * Class Wpdb_Favorite_Repository
 */
final class Wpdb_Favorite_Repository implements Favorite_Repository {

	/**
	 * @return string
	 */
	private function table() {
		global $wpdb;
		return $wpdb->prefix . 'wpchill_favorites';
	}

	/**
	 * {@inheritdoc}
	 */
	public function star( $object_id, $object_type = 'attachment' ) {
		global $wpdb;

		$object_id   = (int) $object_id;
		$object_type = (string) $object_type;
		$existing    = $this->find_row( $object_id, $object_type );
		if ( null !== $existing ) {
			return $existing;
		}

		$wpdb->insert(
			$this->table(),
			array(
				'object_id'   => $object_id,
				'object_type' => $object_type,
			),
			array( '%d', '%s' )
		);

		$row = $this->find_row( $object_id, $object_type );
		return null !== $row ? $row : array(
			'id'          => (int) $wpdb->insert_id,
			'object_id'   => $object_id,
			'object_type' => $object_type,
		);
	}

	/**
	 * {@inheritdoc}
	 */
	public function unstar( $object_id, $object_type = 'attachment' ) {
		global $wpdb;

		return (int) $wpdb->delete(
			$this->table(),
			array(
				'object_id'   => (int) $object_id,
				'object_type' => (string) $object_type,
			),
			array( '%d', '%s' )
		);
	}

	/**
	 * {@inheritdoc}
	 */
	public function is_favorite( $object_id, $object_type = 'attachment' ) {
		return null !== $this->find_row( (int) $object_id, (string) $object_type );
	}

	/**
	 * {@inheritdoc}
	 */
	public function object_ids( $object_type = 'attachment' ) {
		global $wpdb;

		$table = $this->table();
		$ids   = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT object_id FROM {$table} WHERE object_type = %s ORDER BY object_id ASC", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name from prefix.
				(string) $object_type
			)
		);

		if ( ! is_array( $ids ) ) {
			return array();
		}

		return array_map( 'intval', $ids );
	}

	/**
	 * {@inheritdoc}
	 */
	public function count( $object_type = 'attachment' ) {
		global $wpdb;

		$table = $this->table();
		$count = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$table} WHERE object_type = %s", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name from prefix.
				(string) $object_type
			)
		);

		return (int) $count;
	}

	/**
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return array|null
	 */
	private function find_row( $object_id, $object_type ) {
		global $wpdb;

		$table = $this->table();
		$row   = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT id, object_id, object_type FROM {$table} WHERE object_id = %d AND object_type = %s LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- table name from prefix.
				(int) $object_id,
				(string) $object_type
			),
			ARRAY_A
		);

		if ( ! is_array( $row ) ) {
			return null;
		}

		return array(
			'id'          => (int) $row['id'],
			'object_id'   => (int) $row['object_id'],
			'object_type' => (string) $row['object_type'],
		);
	}
}
