<?php
/**
 * Host-registered source groups besides All / Uncategorized / media folders.
 *
 * The seam a host fills (ADR 0062, part 6): no storage flag stands in front of
 * it. What the sidebars list is still decided by their callers.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Source_Group_Registry
 */
final class Source_Group_Registry {

	/**
	 * @var array[]
	 */
	private $groups = array();

	/**
	 * @param string                     $id      Source group id (host-chosen).
	 * @param string                     $label   Sidebar label.
	 * @param Source_Group_List_Adapter  $adapter List adapter.
	 * @return bool True when registered; false for an empty id or one already registered (the first wins).
	 */
	public function register( $id, $label, Source_Group_List_Adapter $adapter ) {
		$id = sanitize_key( (string) $id );
		if ( '' === $id || isset( $this->groups[ $id ] ) ) {
			return false;
		}

		$this->groups[ $id ] = array(
			'id'      => $id,
			'label'   => (string) $label,
			'adapter' => $adapter,
		);

		return true;
	}

	/**
	 * @return array[] Registered groups (id, label, adapter).
	 */
	public function all() {
		return array_values( $this->groups );
	}

	/**
	 * @param string $id Source group id.
	 * @return array{id:string,label:string,adapter:Source_Group_List_Adapter}|null
	 */
	public function find( $id ) {
		$id = sanitize_key( (string) $id );
		if ( '' === $id || ! isset( $this->groups[ $id ] ) ) {
			return null;
		}

		return $this->groups[ $id ];
	}

	/**
	 * Public source-group rows (no list adapters).
	 *
	 * @return array[]
	 */
	public function summaries() {
		$out = array();
		foreach ( $this->all() as $group ) {
			$out[] = array(
				'id'    => (string) $group['id'],
				'label' => (string) $group['label'],
			);
		}
		return $out;
	}
}
