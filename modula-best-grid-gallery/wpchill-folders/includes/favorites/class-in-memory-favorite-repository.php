<?php
/**
 * In-memory favorite repository (CLI tests).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Favorites;

defined( 'ABSPATH' ) || exit;

/**
 * Class In_Memory_Favorite_Repository
 */
final class In_Memory_Favorite_Repository implements Favorite_Repository {

	/**
	 * @var array<string, array>
	 */
	private $rows = array();

	/**
	 * @var int
	 */
	private $next_id = 1;

	/**
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return string
	 */
	private function key( $object_id, $object_type ) {
		return (string) $object_type . ':' . (int) $object_id;
	}

	/**
	 * {@inheritdoc}
	 */
	public function star( $object_id, $object_type = 'attachment' ) {
		$key = $this->key( $object_id, $object_type );
		if ( isset( $this->rows[ $key ] ) ) {
			return $this->rows[ $key ];
		}

		$row = array(
			'id'          => $this->next_id++,
			'object_id'   => (int) $object_id,
			'object_type' => (string) $object_type,
		);
		$this->rows[ $key ] = $row;
		return $row;
	}

	/**
	 * {@inheritdoc}
	 */
	public function unstar( $object_id, $object_type = 'attachment' ) {
		$key = $this->key( $object_id, $object_type );
		if ( ! isset( $this->rows[ $key ] ) ) {
			return 0;
		}
		unset( $this->rows[ $key ] );
		return 1;
	}

	/**
	 * {@inheritdoc}
	 */
	public function is_favorite( $object_id, $object_type = 'attachment' ) {
		return isset( $this->rows[ $this->key( $object_id, $object_type ) ] );
	}

	/**
	 * {@inheritdoc}
	 */
	public function object_ids( $object_type = 'attachment' ) {
		$ids = array();
		foreach ( $this->rows as $row ) {
			if ( (string) $row['object_type'] === (string) $object_type ) {
				$ids[] = (int) $row['object_id'];
			}
		}
		sort( $ids, SORT_NUMERIC );
		return $ids;
	}

	/**
	 * {@inheritdoc}
	 */
	public function count( $object_type = 'attachment' ) {
		return count( $this->object_ids( $object_type ) );
	}
}
