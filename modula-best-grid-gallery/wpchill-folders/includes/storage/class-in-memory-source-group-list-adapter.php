<?php
/**
 * In-memory source-group list adapter (CLI tests).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class In_Memory_Source_Group_List_Adapter
 */
final class In_Memory_Source_Group_List_Adapter implements Source_Group_List_Adapter {

	/**
	 * @var array
	 */
	private $children;

	/**
	 * @param array $children Rows returned by list_children().
	 */
	public function __construct( array $children ) {
		$this->children = $children;
	}

	/**
	 * {@inheritdoc}
	 */
	public function list_children( $parent_key = '' ) {
		$parent_key = (string) $parent_key;
		if ( $this->is_parent_map() ) {
			return isset( $this->children[ $parent_key ] ) && is_array( $this->children[ $parent_key ] )
				? $this->children[ $parent_key ]
				: array();
		}

		return $this->children;
	}

	/**
	 * @return bool True when children are keyed by parent_key rather than a flat list.
	 */
	private function is_parent_map() {
		if ( array() === $this->children ) {
			return false;
		}

		foreach ( array_keys( $this->children ) as $key ) {
			if ( ! is_int( $key ) ) {
				return true;
			}
		}

		return false;
	}
}
