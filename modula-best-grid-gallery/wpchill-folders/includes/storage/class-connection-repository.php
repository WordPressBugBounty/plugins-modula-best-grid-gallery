<?php
/**
 * Storage connection persistence contract.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Connection_Repository
 */
interface Connection_Repository {

	/**
	 * @param array $row Connection fields without id.
	 * @return array Stored row with id.
	 */
	public function insert( array $row );

	/**
	 * @param string $id Connection id.
	 * @return array|null
	 */
	public function find( $id );

	/**
	 * @return array<int, array>
	 */
	public function all();

	/**
	 * @param string $id   Connection id.
	 * @param array  $data Partial fields.
	 * @return array|null Updated row or null if missing.
	 */
	public function update( $id, array $data );

	/**
	 * @param string $id Connection id.
	 * @return bool
	 */
	public function delete( $id );
}
