<?php
/**
 * Favorite repository contract (per-site stars on foldable objects).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Favorites;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Favorite_Repository
 */
interface Favorite_Repository {

	/**
	 * Star a foldable object (idempotent).
	 *
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return array Favorite row.
	 */
	public function star( $object_id, $object_type = 'attachment' );

	/**
	 * Remove a favorite.
	 *
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return int Rows removed.
	 */
	public function unstar( $object_id, $object_type = 'attachment' );

	/**
	 * Whether the object is starred.
	 *
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @return bool
	 */
	public function is_favorite( $object_id, $object_type = 'attachment' );

	/**
	 * Starred object ids for a type (stable ascending order).
	 *
	 * @param string $object_type Object type.
	 * @return int[]
	 */
	public function object_ids( $object_type = 'attachment' );

	/**
	 * Count of favorites for a type.
	 *
	 * @param string $object_type Object type.
	 * @return int
	 */
	public function count( $object_type = 'attachment' );
}
