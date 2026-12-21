<?php
/**
 * Option-backed storage connection repository (wpchill_* identity).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Option_Connection_Repository
 */
final class Option_Connection_Repository implements Connection_Repository {

	const OPTION_KEY = 'wpchill_folders_storage_connections';

	/**
	 * {@inheritdoc}
	 */
	public function insert( array $row ) {
		$rows        = $this->load();
		$id          = isset( $row['id'] ) ? (string) $row['id'] : wp_generate_uuid4();
		$row['id']   = $id;
		$rows[ $id ] = $row;
		$this->save( $rows );
		return $row;
	}

	/**
	 * {@inheritdoc}
	 */
	public function find( $id ) {
		$rows = $this->load();
		$id   = (string) $id;
		return isset( $rows[ $id ] ) ? $rows[ $id ] : null;
	}

	/**
	 * {@inheritdoc}
	 */
	public function all() {
		return array_values( $this->load() );
	}

	/**
	 * {@inheritdoc}
	 */
	public function update( $id, array $data ) {
		$rows = $this->load();
		$id   = (string) $id;
		if ( ! isset( $rows[ $id ] ) ) {
			return null;
		}
		unset( $data['id'] );
		$rows[ $id ] = array_merge( $rows[ $id ], $data );
		$this->save( $rows );
		return $rows[ $id ];
	}

	/**
	 * {@inheritdoc}
	 */
	public function delete( $id ) {
		$rows = $this->load();
		$id   = (string) $id;
		if ( ! isset( $rows[ $id ] ) ) {
			return false;
		}
		unset( $rows[ $id ] );
		$this->save( $rows );
		return true;
	}

	/**
	 * @return array<string, array>
	 */
	private function load() {
		if ( ! function_exists( 'get_option' ) ) {
			return array();
		}
		$stored = get_option( self::OPTION_KEY, array() );
		if ( ! is_array( $stored ) ) {
			return array();
		}
		return $stored;
	}

	/**
	 * @param array<string, array> $rows Rows keyed by id.
	 * @return void
	 */
	private function save( array $rows ) {
		if ( ! function_exists( 'update_option' ) ) {
			return;
		}
		update_option( self::OPTION_KEY, $rows, false );
	}
}
