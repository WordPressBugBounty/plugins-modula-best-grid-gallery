<?php
/**
 * In-memory folder repository (tests / no $wpdb).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Folders;

use WPChill\Folders\Scopes\Folder_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * Class In_Memory_Folder_Repository
 */
final class In_Memory_Folder_Repository implements Folder_Repository {

	/**
	 * Rows and the next id, shared by every scope view of this store.
	 *
	 * @var \stdClass {rows: array<int, array>, next_id: int}
	 */
	private $store;

	/**
	 * @var string
	 */
	private $scope = Folder_Scope::MEDIA;

	/**
	 * An empty store, seen through the media scope.
	 */
	public function __construct() {
		$this->store          = new \stdClass();
		$this->store->rows    = array();
		$this->store->next_id = 1;
	}

	/**
	 * {@inheritdoc}
	 */
	public function for_scope( $scope ) {
		$view        = clone $this;
		$view->scope = (string) $scope;
		return $view;
	}

	/**
	 * {@inheritdoc}
	 */
	public function insert( array $row ) {
		$id = isset( $row['id'] ) ? (int) $row['id'] : 0;
		if ( $id > 0 && isset( $this->store->rows[ $id ] ) ) {
			return null;
		}
		if ( $id <= 0 ) {
			$id = $this->store->next_id;
		}
		$this->store->next_id = max( $this->store->next_id, $id + 1 );
		$row['id']            = $id;
		$row['parent_id']     = array_key_exists( 'parent_id', $row ) ? $row['parent_id'] : null;
		$row['menu_order']    = isset( $row['menu_order'] ) ? (int) $row['menu_order'] : 0;
		$row['owner_user_id'] = array_key_exists( 'owner_user_id', $row ) ? $row['owner_user_id'] : null;
		$row['connection_id'] = array_key_exists( 'connection_id', $row ) && null !== $row['connection_id'] && '' !== (string) $row['connection_id']
			? (string) $row['connection_id']
			: null;
		$row['remote_prefix'] = array_key_exists( 'remote_prefix', $row ) && null !== $row['remote_prefix'] && '' !== (string) $row['remote_prefix']
			? (string) $row['remote_prefix']
			: null;
		$row['color']         = array_key_exists( 'color', $row ) && null !== $row['color'] && '' !== (string) $row['color']
			? (string) $row['color']
			: null;
		$row['scope']         = $this->scope;

		$this->store->rows[ $id ] = $row;
		return $row;
	}

	/**
	 * {@inheritdoc}
	 */
	public function taken_ids( array $ids ) {
		$taken = array();
		foreach ( $ids as $id ) {
			if ( isset( $this->store->rows[ (int) $id ] ) ) {
				$taken[] = (int) $id;
			}
		}
		return $taken;
	}

	/**
	 * {@inheritdoc}
	 */
	public function find( $id ) {
		$id = (int) $id;
		return $this->in_scope( $id ) ? $this->store->rows[ $id ] : null;
	}

	/**
	 * {@inheritdoc}
	 */
	public function all_flat() {
		$rows = array();
		foreach ( $this->store->rows as $row ) {
			if ( $this->scope === $row['scope'] ) {
				$rows[] = $row;
			}
		}
		usort(
			$rows,
			static function ( $a, $b ) {
				$order = ( (int) $a['menu_order'] ) <=> ( (int) $b['menu_order'] );
				if ( 0 !== $order ) {
					return $order;
				}
				return ( (int) $a['id'] ) <=> ( (int) $b['id'] );
			}
		);
		return $rows;
	}

	/**
	 * {@inheritdoc}
	 */
	public function update( $id, array $data ) {
		$id = (int) $id;
		if ( ! $this->in_scope( $id ) ) {
			return null;
		}
		unset( $data['scope'] );
		$this->store->rows[ $id ] = array_merge( $this->store->rows[ $id ], $data );
		return $this->store->rows[ $id ];
	}

	/**
	 * {@inheritdoc}
	 */
	public function delete( $id ) {
		$id = (int) $id;
		if ( ! $this->in_scope( $id ) ) {
			return false;
		}
		unset( $this->store->rows[ $id ] );
		return true;
	}

	/**
	 * @param int $id Folder id.
	 * @return bool
	 */
	private function in_scope( $id ) {
		return isset( $this->store->rows[ $id ] ) && $this->scope === $this->store->rows[ $id ]['scope'];
	}
}
