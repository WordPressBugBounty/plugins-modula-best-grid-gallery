<?php
/**
 * Post-meta backed provider map repository.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

use WPChill\Folders\Mutation_Lock;

defined( 'ABSPATH' ) || exit;

/**
 * Class Option_Provider_Map_Repository
 *
 * The map is post meta `_wpchill_storage` (Provider_Map). The reverse index,
 * connection and key => attachment, is one post meta row per attachment,
 * `_wpchill_storage_index` = "connection_id\nkey": saving a map writes two
 * rows of that attachment only, whatever the number of maps on the site, two
 * writers never rewrite each other's entries, and WordPress removes both rows
 * with the attachment by any route.
 *
 * Until ticket 10 the index was one option rewritten on every change
 * (OPTION_KEY). migrate_legacy_index() moves a site off it: it writes the
 * index row of every map in pages and deletes the option at the end, so it
 * is safe to interrupt and to repeat. Until it is done, readers also consult
 * the option, trusting an entry only when its attachment exists and its map
 * names the same object.
 *
 * Every write takes the `storage` lock; a writer that cannot get it gets
 * wpchill_folders_operation_busy and writes nothing. The class keeps its
 * name because Pro constructs it.
 */
final class Option_Provider_Map_Repository implements Provider_Map_Repository {

	/**
	 * The index option before ticket 10. Read and cleared only by this class.
	 */
	const OPTION_KEY = 'wpchill_folders_storage_maps';

	const META_KEY = '_wpchill_storage';

	const INDEX_META_KEY = '_wpchill_storage_index';

	/**
	 * Migration progress: array{cursor:int, done:bool}. Autoloaded, so a migrated site reads nothing more.
	 */
	const MIGRATION_OPTION = 'wpchill_folders_storage_index_migration';

	/**
	 * Maps migrated per call.
	 */
	const MIGRATION_BATCH = 200;

	/**
	 * {@inheritdoc}
	 */
	public function save( $attachment_id, array $map ) {
		return Mutation_Lock::run(
			'storage',
			function () use ( $attachment_id, $map ) {
				return $this->save_locked( (int) $attachment_id, $map );
			}
		);
	}

	/**
	 * @param int   $attachment_id Attachment id.
	 * @param array $map           Map.
	 * @return array
	 */
	private function save_locked( $attachment_id, array $map ) {
		$meta = Provider_Map::stored( $map, $this->find_by_attachment( $attachment_id ) );

		// The map is the switch (ticket 08); the index row that finds it follows.
		if ( function_exists( 'update_post_meta' ) ) {
			update_post_meta( $attachment_id, self::META_KEY, $meta );
			update_post_meta( $attachment_id, self::INDEX_META_KEY, self::index_value( $meta['connection_id'], $meta['key'] ) );
		}

		return Provider_Map::read( $attachment_id, $meta );
	}

	/**
	 * {@inheritdoc}
	 */
	public function find_by_attachment( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		if ( ! function_exists( 'get_post_meta' ) ) {
			return null;
		}
		$meta = get_post_meta( $attachment_id, self::META_KEY, true );
		if ( ! is_array( $meta ) || empty( $meta['connection_id'] ) || empty( $meta['key'] ) ) {
			return null;
		}
		return Provider_Map::read( $attachment_id, $meta );
	}

	/**
	 * {@inheritdoc}
	 */
	public function find_attachment_id( $connection_id, $key ) {
		$connection_id = (string) $connection_id;
		$key           = (string) $key;
		$owners        = $this->owners( $connection_id, array( $key ) );
		if ( isset( $owners[ $key ] ) ) {
			return $owners[ $key ];
		}
		$legacy = $this->legacy_owner( $connection_id, $key );
		return $legacy > 0 ? $legacy : null;
	}

	/**
	 * {@inheritdoc}
	 */
	public function ingested_keys( $connection_id, array $keys ) {
		$connection_id = (string) $connection_id;
		$keys          = array_values( array_unique( array_map( 'strval', $keys ) ) );
		$indexed       = $this->owners( $connection_id, $keys );
		foreach ( $keys as $key ) {
			if ( ! isset( $indexed[ $key ] ) ) {
				$legacy = $this->legacy_owner( $connection_id, $key );
				if ( $legacy > 0 ) {
					$indexed[ $key ] = $legacy;
				}
			}
		}

		// An entry whose attachment was deleted (or an ingest that never finished) is not a map.
		$live = $this->live_attachment_ids( array_values( array_unique( $indexed ) ) );
		$out  = array();
		foreach ( $indexed as $key => $attachment_id ) {
			if ( isset( $live[ $attachment_id ] ) ) {
				$out[ $key ] = true;
			}
		}
		return $out;
	}

	/**
	 * {@inheritdoc}
	 */
	public function count_for_connection( $connection_id ) {
		$count = 0;
		foreach ( $this->index_entries() as $entry ) {
			if ( (string) $connection_id === $entry['connection_id'] ) {
				++$count;
			}
		}
		return $count;
	}

	/**
	 * {@inheritdoc}
	 */
	public function index_entries() {
		$entries = array();
		$seen    = array();
		foreach ( $this->index_rows() as $row ) {
			$entries[] = $row;

			$seen[ self::index_value( $row['connection_id'], $row['key'] ) ] = true;
		}
		foreach ( $this->legacy_index() as $connection_id => $objects ) {
			foreach ( (array) $objects as $key => $attachment_id ) {
				$value = self::index_value( (string) $connection_id, (string) $key );
				if ( isset( $seen[ $value ] ) || ! $this->is_live_owner( (string) $connection_id, (string) $key, (int) $attachment_id ) ) {
					continue;
				}
				$entries[]      = array(
					'connection_id' => (string) $connection_id,
					'key'           => (string) $key,
					'attachment_id' => (int) $attachment_id,
				);
				$seen[ $value ] = true;
			}
		}
		return $entries;
	}

	/**
	 * {@inheritdoc}
	 */
	public function mapped_attachment_ids( $after = 0, $limit = 0 ) {
		global $wpdb;
		if ( ! isset( $wpdb ) ) {
			return array();
		}
		$sql  = "SELECT DISTINCT post_id FROM {$wpdb->postmeta} WHERE meta_key = %s AND post_id > %d ORDER BY post_id ASC";
		$args = array( self::META_KEY, (int) $after );
		if ( (int) $limit > 0 ) {
			$sql   .= ' LIMIT %d';
			$args[] = (int) $limit;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- One page of post ids by meta key; no core API lists them without loading the posts. $sql holds placeholders only.
		$ids = $wpdb->get_col( $wpdb->prepare( $sql, $args ) );
		$ids = array_map( 'intval', is_array( $ids ) ? $ids : array() );
		sort( $ids, SORT_NUMERIC );
		return $ids;
	}

	/**
	 * {@inheritdoc}
	 */
	public function delete( $attachment_id ) {
		return Mutation_Lock::run(
			'storage',
			function () use ( $attachment_id ) {
				return $this->delete_locked( (int) $attachment_id );
			}
		);
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return bool
	 */
	private function delete_locked( $attachment_id ) {
		// WordPress may already have removed post metadata.
		if ( function_exists( 'delete_post_meta' ) ) {
			delete_post_meta( $attachment_id, self::META_KEY );
			delete_post_meta( $attachment_id, self::INDEX_META_KEY );
		}
		$this->drop_legacy_entries( $attachment_id );
		return true;
	}

	/**
	 * Remove the attachment from the index option while a site is not migrated.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return void
	 */
	private function drop_legacy_entries( $attachment_id ) {
		$legacy = $this->legacy_index();
		if ( array() === $legacy ) {
			return;
		}
		foreach ( $legacy as $connection_id => $objects ) {
			foreach ( (array) $objects as $key => $mapped_id ) {
				if ( (int) $mapped_id === $attachment_id ) {
					unset( $legacy[ $connection_id ][ $key ] );
				}
			}
		}
		update_option( self::OPTION_KEY, array_filter( $legacy ), false );
	}

	/**
	 * {@inheritdoc}
	 */
	public function reindex( $attachment_id ) {
		return Mutation_Lock::run(
			'storage',
			function () use ( $attachment_id ) {
				return $this->reindex_locked( (int) $attachment_id );
			}
		);
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return true
	 */
	private function reindex_locked( $attachment_id ) {
		if ( ! function_exists( 'update_post_meta' ) ) {
			return true;
		}
		// This request may have cached the meta before another request, now held off by the lock, changed the map.
		if ( function_exists( 'wp_cache_delete' ) ) {
			wp_cache_delete( $attachment_id, 'post_meta' );
		}
		$map = $this->find_by_attachment( $attachment_id );
		if ( null === $map ) {
			delete_post_meta( $attachment_id, self::INDEX_META_KEY );
			$this->drop_legacy_entries( $attachment_id );
			return true;
		}
		update_post_meta( $attachment_id, self::INDEX_META_KEY, self::index_value( $map['connection_id'], $map['key'] ) );
		return true;
	}

	/**
	 * {@inheritdoc}
	 */
	public function drop_dead_entries() {
		global $wpdb;
		if ( ! isset( $wpdb ) ) {
			return 0;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- One bounded clean-up of index rows whose post is gone (removed by SQL, outside WordPress's deletion); no core API deletes meta of a post that no longer exists.
		$dropped = $wpdb->query( $wpdb->prepare( "DELETE pm FROM {$wpdb->postmeta} pm LEFT JOIN {$wpdb->posts} p ON p.ID = pm.post_id WHERE pm.meta_key = %s AND p.ID IS NULL", self::INDEX_META_KEY ) );
		return is_numeric( $dropped ) ? (int) $dropped : 0;
	}

	/**
	 * Move one page of a site off the index option (see the class comment).
	 *
	 * Each map gets its index row, unless the option gives its key to another
	 * attachment that still exists and maps the same object (a key two
	 * attachments already share keeps the owner it had). Entries of deleted
	 * attachments and entries the maps contradict are not carried over.
	 *
	 * @param int $limit Maps per call.
	 * @return bool|\WP_Error True when the site is migrated, false when more pages remain; busy when the lock is held.
	 */
	public function migrate_legacy_index( $limit = self::MIGRATION_BATCH ) {
		if ( $this->is_migrated() ) {
			return true;
		}
		return Mutation_Lock::run(
			'storage',
			function () use ( $limit ) {
				return $this->migrate_page( max( 1, (int) $limit ) );
			},
			0
		);
	}

	/**
	 * @param int $limit Maps per call.
	 * @return bool
	 */
	private function migrate_page( $limit ) {
		$state  = $this->migration_state();
		$legacy = function_exists( 'get_option' ) ? get_option( self::OPTION_KEY, array() ) : array();
		$legacy = is_array( $legacy ) ? $legacy : array();
		$ids    = $this->mapped_attachment_ids( $state['cursor'], $limit );
		foreach ( $ids as $attachment_id ) {
			$map = $this->find_by_attachment( $attachment_id );
			if ( null === $map || $this->cedes_key( $map, $legacy ) ) {
				continue;
			}
			$value = self::index_value( $map['connection_id'], $map['key'] );
			if ( get_post_meta( $attachment_id, self::INDEX_META_KEY, true ) !== $value ) {
				update_post_meta( $attachment_id, self::INDEX_META_KEY, $value );
			}
		}

		if ( count( $ids ) >= $limit ) {
			self::save_migration_state( (int) end( $ids ), false );
			return false;
		}
		// Every map has its row: the option goes last, so a repeat after a cut-off starts again safely.
		delete_option( self::OPTION_KEY );
		self::save_migration_state( 0, true );
		return true;
	}

	/**
	 * @param int  $cursor Last attachment id migrated.
	 * @param bool $done   Whether the site is migrated.
	 * @return void
	 */
	private static function save_migration_state( $cursor, $done ) {
		update_option(
			self::MIGRATION_OPTION,
			array(
				'cursor' => (int) $cursor,
				'done'   => (bool) $done,
			),
			true
		);
	}

	/**
	 * Whether another live attachment on the same object owns the map's key: the
	 * option gives it the key, or (on a repeat, once the option is gone) it already
	 * has the index row.
	 *
	 * @param array $map    Map being migrated.
	 * @param array $legacy Index option.
	 * @return bool
	 */
	private function cedes_key( array $map, array $legacy ) {
		$indexed = $this->owners( $map['connection_id'], array( $map['key'] ) );
		$owners  = array(
			isset( $legacy[ $map['connection_id'] ][ $map['key'] ] ) ? (int) $legacy[ $map['connection_id'] ][ $map['key'] ] : 0,
			isset( $indexed[ $map['key'] ] ) ? $indexed[ $map['key'] ] : 0,
		);
		foreach ( $owners as $owner ) {
			if ( $owner > 0 && $owner !== (int) $map['attachment_id'] && $this->is_live_owner( $map['connection_id'], $map['key'], $owner ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * @return bool
	 */
	public function is_migrated() {
		return $this->migration_state()['done'];
	}

	/**
	 * The index rows as they are stored, plus the index option while a site is not migrated,
	 * for a revision hash (Modula's abilities). With $lock the rows are read FOR UPDATE.
	 *
	 * @param bool $lock Lock the rows (inside a transaction).
	 * @return array[]
	 */
	public static function revision_rows( $lock = false ) {
		global $wpdb;
		$suffix = $lock ? ' FOR UPDATE' : '';
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- A revision must read the rows themselves, locked in the caller's transaction; $suffix is a fixed clause.
		$index = $wpdb->get_results( $wpdb->prepare( "SELECT post_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key = %s ORDER BY meta_id" . $suffix, self::INDEX_META_KEY ), ARRAY_A );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.NotPrepared -- As above, for the legacy option row.
		$legacy = $wpdb->get_results( $wpdb->prepare( "SELECT option_name, option_value FROM {$wpdb->options} WHERE option_name = %s" . $suffix, self::OPTION_KEY ), ARRAY_A );
		if ( null === $index || null === $legacy || $wpdb->last_error ) {
			throw new \RuntimeException( 'Storage index revision query failed.' );
		}
		return array_merge( $index, $legacy );
	}

	/**
	 * Forget cached copies of the index option (after a rolled-back transaction).
	 *
	 * @return void
	 */
	public static function forget_cache() {
		if ( function_exists( 'wp_cache_delete' ) ) {
			wp_cache_delete( self::OPTION_KEY, 'options' );
		}
	}

	/**
	 * @param string $connection_id Connection id.
	 * @param string $key           Object key.
	 * @return string
	 */
	private static function index_value( $connection_id, $key ) {
		return (string) $connection_id . "\n" . (string) $key;
	}

	/**
	 * Newest index row per key among the given keys.
	 *
	 * The comparison is repeated in PHP: MySQL compares meta_value without
	 * case or trailing spaces, object keys are compared exactly.
	 *
	 * @param string   $connection_id Connection id.
	 * @param string[] $keys          Object keys.
	 * @return array<string, int> key => attachment id.
	 */
	private function owners( $connection_id, array $keys ) {
		global $wpdb;
		if ( ! isset( $wpdb ) || array() === $keys ) {
			return array();
		}
		$values = array();
		foreach ( $keys as $key ) {
			$values[] = self::index_value( $connection_id, $key );
		}
		$placeholders = implode( ',', array_fill( 0, count( $values ), '%s' ) );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare -- One lookup per listing page; $placeholders holds one %s per key, which the sniff cannot see.
		$rows   = $wpdb->get_results( $wpdb->prepare( "SELECT post_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key = %s AND meta_value IN ($placeholders) ORDER BY meta_id DESC", array_merge( array( self::INDEX_META_KEY ), $values ) ), ARRAY_A );
		$wanted = array_flip( $values );
		$owners = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			$value = (string) $row['meta_value'];
			if ( ! isset( $wanted[ $value ] ) ) {
				continue;
			}
			$key = substr( $value, strlen( (string) $connection_id ) + 1 );
			if ( ! isset( $owners[ $key ] ) ) {
				$owners[ $key ] = (int) $row['post_id'];
			}
		}
		return $owners;
	}

	/**
	 * @return array<int, array{connection_id:string, key:string, attachment_id:int}>
	 */
	private function index_rows() {
		global $wpdb;
		if ( ! isset( $wpdb ) ) {
			return array();
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- The whole index for the scan and the connection guard; post meta has no API to list a key across posts.
		$rows    = $wpdb->get_results( $wpdb->prepare( "SELECT post_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key = %s ORDER BY meta_id", self::INDEX_META_KEY ), ARRAY_A );
		$entries = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			$parts = explode( "\n", (string) $row['meta_value'], 2 );
			if ( 2 !== count( $parts ) ) {
				continue;
			}
			$entries[] = array(
				'connection_id' => $parts[0],
				'key'           => $parts[1],
				'attachment_id' => (int) $row['post_id'],
			);
		}
		return $entries;
	}

	/**
	 * @return array<string, array<string, int>> The index option while the site is not migrated; empty after.
	 */
	private function legacy_index() {
		if ( ! function_exists( 'get_option' ) || $this->is_migrated() ) {
			return array();
		}
		$stored = get_option( self::OPTION_KEY, array() );
		return is_array( $stored ) ? $stored : array();
	}

	/**
	 * @param string $connection_id Connection id.
	 * @param string $key           Object key.
	 * @return int The attachment the index option gives the key to, when that entry is still true; 0 otherwise.
	 */
	private function legacy_owner( $connection_id, $key ) {
		$legacy = $this->legacy_index();
		$owner  = isset( $legacy[ $connection_id ][ $key ] ) ? (int) $legacy[ $connection_id ][ $key ] : 0;
		return $owner > 0 && $this->is_live_owner( $connection_id, $key, $owner ) ? $owner : 0;
	}

	/**
	 * @param string $connection_id Connection id.
	 * @param string $key           Object key.
	 * @param int    $attachment_id Attachment the entry names.
	 * @return bool Whether the attachment exists and its map names this object.
	 */
	private function is_live_owner( $connection_id, $key, $attachment_id ) {
		if ( function_exists( 'get_post' ) && ! get_post( $attachment_id ) ) {
			return false;
		}
		$map = $this->find_by_attachment( $attachment_id );
		return null !== $map && $connection_id === $map['connection_id'] && $key === $map['key'];
	}

	/**
	 * @return array{cursor:int, done:bool}
	 */
	private function migration_state() {
		$state = function_exists( 'get_option' ) ? get_option( self::MIGRATION_OPTION, array() ) : array();
		$state = is_array( $state ) ? $state : array();
		return array(
			'cursor' => isset( $state['cursor'] ) ? (int) $state['cursor'] : 0,
			'done'   => ! empty( $state['done'] ),
		);
	}

	/**
	 * Attachments among the ids that exist and are not an unfinished ingest (auto-draft).
	 *
	 * @param int[] $ids Attachment ids (one listing page at most).
	 * @return array<int, true>
	 */
	private function live_attachment_ids( array $ids ) {
		global $wpdb;
		if ( array() === $ids ) {
			return array();
		}
		if ( ! isset( $wpdb ) ) {
			// In-memory consumers have no posts to check against.
			return array_fill_keys( $ids, true );
		}
		$placeholders = implode( ',', array_fill( 0, count( $ids ), '%d' ) );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare -- One bounded existence check per listing page; $placeholders holds one %d per id, which the sniff cannot see.
		$found = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_type = 'attachment' AND post_status <> %s AND ID IN ($placeholders)", array_merge( array( Provider_Map::UNFINISHED_INGEST_STATUS ), $ids ) ) );
		return array_fill_keys( array_map( 'intval', is_array( $found ) ? $found : array() ), true );
	}
}
