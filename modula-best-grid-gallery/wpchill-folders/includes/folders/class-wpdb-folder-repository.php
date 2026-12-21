<?php
/**
 * $wpdb-backed folder repository.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Folders;

use WPChill\Folders\Scopes\Folder_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * Class Wpdb_Folder_Repository
 */
final class Wpdb_Folder_Repository implements Folder_Repository {

	/**
	 * @var string
	 */
	private $scope;

	/**
	 * @param string $scope Folder scope id (media by default).
	 */
	public function __construct( $scope = Folder_Scope::MEDIA ) {
		$this->scope = (string) $scope;
	}

	/**
	 * {@inheritdoc}
	 */
	public function for_scope( $scope ) {
		return new self( $scope );
	}

	/**
	 * @return string
	 */
	private function table() {
		global $wpdb;
		return $wpdb->prefix . 'wpchill_folders';
	}

	/**
	 * {@inheritdoc}
	 */
	public function insert( array $row ) {
		global $wpdb;

		$data = array(
			'name'       => $row['name'],
			'slug'       => $row['slug'],
			'menu_order' => isset( $row['menu_order'] ) ? (int) $row['menu_order'] : 0,
			'scope'      => $this->scope,
		);
		$formats = array( '%s', '%s', '%d', '%s' );

		$id = isset( $row['id'] ) ? (int) $row['id'] : 0;
		if ( $id > 0 ) {
			$data['id'] = $id;
			$formats[]  = '%d';
		}

		if ( array_key_exists( 'parent_id', $row ) && null !== $row['parent_id'] ) {
			$data['parent_id'] = (int) $row['parent_id'];
			$formats[]         = '%d';
		}

		if ( array_key_exists( 'owner_user_id', $row ) && null !== $row['owner_user_id'] ) {
			$data['owner_user_id'] = (int) $row['owner_user_id'];
			$formats[]             = '%d';
		}

		if ( array_key_exists( 'connection_id', $row ) && null !== $row['connection_id'] && '' !== (string) $row['connection_id'] ) {
			$data['connection_id'] = (string) $row['connection_id'];
			$formats[]             = '%s';
		}

		if ( array_key_exists( 'remote_prefix', $row ) && null !== $row['remote_prefix'] && '' !== (string) $row['remote_prefix'] ) {
			$data['remote_prefix'] = (string) $row['remote_prefix'];
			$formats[]             = '%s';
		}

		if ( array_key_exists( 'color', $row ) && null !== $row['color'] && '' !== (string) $row['color'] ) {
			$data['color'] = (string) $row['color'];
			$formats[]     = '%s';
		}

		// A row written under a given id is read back by that id; a failed write is null, not a row.
		if ( false === $wpdb->insert( $this->table(), $data, $formats ) ) {
			return null;
		}

		return $this->find( $id > 0 ? $id : (int) $wpdb->insert_id );
	}

	/**
	 * {@inheritdoc}
	 */
	public function taken_ids( array $ids ) {
		global $wpdb;
		$ids = array_values( array_unique( array_filter( array_map( 'intval', $ids ) ) ) );
		if ( array() === $ids ) {
			return array();
		}
		$table        = $this->table();
		$placeholders = implode( ', ', array_fill( 0, count( $ids ), '%d' ) );
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- fixed table name; the %d placeholders, one per id, are built above, where the sniff cannot see them; read before a restore, not cached.
		$taken = $wpdb->get_col( $wpdb->prepare( "SELECT id FROM {$table} WHERE id IN ( {$placeholders} )", $ids ) );
		return array_map( 'intval', is_array( $taken ) ? $taken : array() );
	}

	/**
	 * {@inheritdoc}
	 */
	public function find( $id ) {
		global $wpdb;
		$id = (int) $id;
		// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- table name is fixed prefix + constant.
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . $this->table() . ' WHERE id = %d AND scope = %s', $id, $this->scope ), ARRAY_A );
		return $row ? $this->normalize( $row ) : null;
	}

	/**
	 * {@inheritdoc}
	 */
	public function all_flat() {
		global $wpdb;
		// phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- table name is fixed prefix + constant.
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . $this->table() . ' WHERE scope = %s ORDER BY menu_order ASC, id ASC', $this->scope ), ARRAY_A );
		if ( ! is_array( $rows ) ) {
			return array();
		}
		return array_map( array( $this, 'normalize' ), $rows );
	}

	/**
	 * {@inheritdoc}
	 */
	public function update( $id, array $data ) {
		global $wpdb;
		$id = (int) $id;

		$fields = array();
		$formats = array();
		if ( array_key_exists( 'name', $data ) ) {
			$fields['name'] = $data['name'];
			$formats[]      = '%s';
		}
		if ( array_key_exists( 'slug', $data ) ) {
			$fields['slug'] = $data['slug'];
			$formats[]      = '%s';
		}
		if ( array_key_exists( 'parent_id', $data ) ) {
			if ( null === $data['parent_id'] ) {
				$fields['parent_id'] = null;
				$formats[]           = null;
			} else {
				$fields['parent_id'] = (int) $data['parent_id'];
				$formats[]           = '%d';
			}
		}
		if ( array_key_exists( 'menu_order', $data ) ) {
			$fields['menu_order'] = (int) $data['menu_order'];
			$formats[]            = '%d';
		}
		if ( array_key_exists( 'owner_user_id', $data ) ) {
			$fields['owner_user_id'] = $data['owner_user_id'];
			$formats[]               = '%d';
		}
		if ( array_key_exists( 'connection_id', $data ) ) {
			$fields['connection_id'] = $data['connection_id'];
			$formats[]               = '%s';
		}
		if ( array_key_exists( 'remote_prefix', $data ) ) {
			$fields['remote_prefix'] = $data['remote_prefix'];
			$formats[]               = '%s';
		}
		if ( array_key_exists( 'color', $data ) ) {
			if ( null === $data['color'] || '' === (string) $data['color'] ) {
				$fields['color'] = null;
				$formats[]       = null;
			} else {
				$fields['color'] = (string) $data['color'];
				$formats[]       = '%s';
			}
		}

		if ( empty( $fields ) ) {
			return $this->find( $id );
		}

		$wpdb->update(
			$this->table(),
			$fields,
			array(
				'id'    => $id,
				'scope' => $this->scope,
			),
			$formats,
			array( '%d', '%s' )
		);
		return $this->find( $id );
	}

	/**
	 * {@inheritdoc}
	 */
	public function delete( $id ) {
		global $wpdb;
		$id     = (int) $id;
		$result = $wpdb->delete(
			$this->table(),
			array(
				'id'    => $id,
				'scope' => $this->scope,
			),
			array( '%d', '%s' )
		);
		return false !== $result && $result > 0;
	}

	/**
	 * @param array $row DB row.
	 * @return array
	 */
	private function normalize( array $row ) {
		return array(
			'id'            => (int) $row['id'],
			'name'          => (string) $row['name'],
			'slug'          => (string) $row['slug'],
			'parent_id'     => null === $row['parent_id'] ? null : (int) $row['parent_id'],
			'menu_order'    => (int) $row['menu_order'],
			'owner_user_id' => null === $row['owner_user_id'] ? null : (int) $row['owner_user_id'],
			'connection_id' => empty( $row['connection_id'] ) ? null : (string) $row['connection_id'],
			'remote_prefix' => empty( $row['remote_prefix'] ) ? null : (string) $row['remote_prefix'],
			'color'         => empty( $row['color'] ) ? null : (string) $row['color'],
			'scope'         => empty( $row['scope'] ) ? Folder_Scope::MEDIA : (string) $row['scope'],
		);
	}
}
