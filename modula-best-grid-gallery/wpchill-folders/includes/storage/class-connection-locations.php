<?php
/**
 * Where each saved connection's objects are, without its credentials.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Connection_Locations
 *
 * The kept reader of connection rows (ADR 0062, part 6; ticket 16, Q-B): it
 * returns only the fields a URL is built from, so the code Lite keeps without
 * Pro never holds an access key or a secret, though the rows stay stored for
 * Pro. Read only: connections are written by the storage feature.
 */
final class Connection_Locations {

	/**
	 * The fields Object_Url builds a URL from, and the row's id.
	 */
	const FIELDS = array( 'id', 'endpoint', 'region', 'bucket', 'public_base_url' );

	/**
	 * @var Connection_Repository
	 */
	private $repository;

	/**
	 * @param Connection_Repository $repository Stored connection rows.
	 */
	public function __construct( Connection_Repository $repository ) {
		$this->repository = $repository;
	}

	/**
	 * @return array<string, array> Every connection's location, keyed by id.
	 */
	public function all() {
		$locations = array();
		foreach ( $this->repository->all() as $row ) {
			if ( is_array( $row ) && isset( $row['id'] ) ) {
				$locations[ (string) $row['id'] ] = self::location( $row );
			}
		}
		return $locations;
	}

	/**
	 * @param string $id Connection id.
	 * @return array|null The connection's location; null when no connection has the id.
	 */
	public function find( $id ) {
		$row = $this->repository->find( (string) $id );
		return is_array( $row ) ? self::location( $row ) : null;
	}

	/**
	 * @param array $row Stored connection row.
	 * @return array{id:string,endpoint:string,region:string,bucket:string,public_base_url:string}
	 */
	private static function location( array $row ) {
		$location = array();
		foreach ( self::FIELDS as $field ) {
			$location[ $field ] = isset( $row[ $field ] ) ? (string) $row[ $field ] : '';
		}
		return $location;
	}
}
