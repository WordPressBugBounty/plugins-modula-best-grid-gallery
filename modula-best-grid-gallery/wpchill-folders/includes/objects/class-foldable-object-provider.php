<?php
/**
 * Foldable object listing contract (host-backed or in-memory for tests).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Objects;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Foldable_Object_Provider
 */
interface Foldable_Object_Provider {

	/**
	 * List foldable objects for a type.
	 *
	 * @param string $object_type Object type.
	 * @return array[] Rows with object_id and object_type.
	 */
	public function list_objects( $object_type = 'attachment' );

	/**
	 * Count foldable objects for a type (no row listing).
	 *
	 * @param string $object_type Object type.
	 * @return int
	 */
	public function count_objects( $object_type = 'attachment' );

	/**
	 * Count foldable objects whose ids are not in the given set.
	 *
	 * @param int[]  $object_ids  Object ids to exclude.
	 * @param string $object_type Object type.
	 * @return int
	 */
	public function count_objects_not_in( array $object_ids, $object_type = 'attachment' );

	/**
	 * Which of the given ids are foldable objects of the type: one bounded
	 * read of the ids asked about, never a listing of every object.
	 *
	 * @param int[]  $object_ids  Object ids (callers bound the list).
	 * @param string $object_type Object type.
	 * @return int[] The ids that exist, in the order given, each once.
	 */
	public function existing_object_ids( array $object_ids, $object_type = 'attachment' );
}
