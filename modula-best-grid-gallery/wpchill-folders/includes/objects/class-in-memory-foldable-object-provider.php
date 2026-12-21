<?php
/**
 * In-memory foldable object provider (CLI tests).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Objects;

defined( 'ABSPATH' ) || exit;

/**
 * Class In_Memory_Foldable_Object_Provider
 */
final class In_Memory_Foldable_Object_Provider implements Foldable_Object_Provider {

	/**
	 * @var array[]
	 */
	private $objects;

	/**
	 * @param array[] $objects Rows with object_id and object_type.
	 */
	public function __construct( array $objects ) {
		$this->objects = $objects;
	}

	/**
	 * {@inheritdoc}
	 */
	public function list_objects( $object_type = 'attachment' ) {
		$out = array();
		foreach ( $this->objects as $row ) {
			if ( (string) $row['object_type'] !== (string) $object_type ) {
				continue;
			}
			$out[] = array(
				'object_id'   => (int) $row['object_id'],
				'object_type' => (string) $row['object_type'],
			);
		}
		usort(
			$out,
			static function ( $a, $b ) {
				return ( (int) $a['object_id'] ) <=> ( (int) $b['object_id'] );
			}
		);
		return $out;
	}

	/**
	 * {@inheritdoc}
	 */
	public function count_objects( $object_type = 'attachment' ) {
		return count( $this->list_objects( $object_type ) );
	}

	/**
	 * {@inheritdoc}
	 */
	public function count_objects_not_in( array $object_ids, $object_type = 'attachment' ) {
		$excluded = array();
		foreach ( $object_ids as $object_id ) {
			$excluded[ (int) $object_id ] = true;
		}

		$count = 0;
		foreach ( $this->list_objects( $object_type ) as $row ) {
			if ( isset( $excluded[ (int) $row['object_id'] ] ) ) {
				continue;
			}
			++$count;
		}
		return $count;
	}

	/**
	 * {@inheritdoc}
	 */
	public function existing_object_ids( array $object_ids, $object_type = 'attachment' ) {
		$known = array_flip( array_column( $this->list_objects( $object_type ), 'object_id' ) );
		$found = array();
		foreach ( $object_ids as $object_id ) {
			$object_id = (int) $object_id;
			if ( isset( $known[ $object_id ] ) ) {
				$found[ $object_id ] = $object_id;
			}
		}
		return array_values( $found );
	}
}
