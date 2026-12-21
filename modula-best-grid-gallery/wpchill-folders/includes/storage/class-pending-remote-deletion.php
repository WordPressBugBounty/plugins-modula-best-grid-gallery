<?php
/**
 * Bucket objects still to delete for an attachment that no longer maps them.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Pending_Remote_Deletion
 *
 * One option per attachment (not autoloaded), written before the first
 * DELETE and shortened after each confirmed one, so a deletion cut off or
 * refused by the bucket can be finished later, and the scan reports it
 * meanwhile. The attachment's post meta cannot hold it: WordPress deletes
 * that with the post. It is not an index entry: nothing finds an attachment
 * through it.
 *
 * Two kinds:
 * - deletion: the attachment was deleted (Attachment_Deletion, delete from
 *   bucket); Cloud_Delete_Service finishes it.
 * - onload: the attachment was brought back to the site and the objects the
 *   plugin uploaded for it are left to delete (Attachment_Onload); onload run
 *   again finishes it. If WordPress deletes the attachment meanwhile, the
 *   record is finished as a deletion.
 *
 * A record is array{attachment_id:int, connection_id:string, key:string
 * (the original's), origin:string, kind:string, keys:string[] (left to
 * delete), changed:string[] (left in the bucket for good: the object changed
 * since the plugin uploaded it; no automatic run deletes it, only an explicit
 * request), error:string (why the last run stopped, '' before any run)}.
 */
final class Pending_Remote_Deletion {

	const OPTION_PREFIX = 'wpchill_folders_storage_delete_';

	/**
	 * Set when a deletion was recorded with nothing registered to finish it (no Pro): whoever finishes
	 * deletions drains the records when it is active again (paid-code-to-pro 28). Autoloaded, so
	 * asking costs no query. It is not under OPTION_PREFIX, which names one record per attachment.
	 */
	const WAITING_OPTION = 'wpchill_folders_storage_deletions_waiting';

	const KIND_DELETION = 'deletion';

	const KIND_ONLOAD = 'onload';

	/**
	 * Scan reason of a key left in the bucket because its object changed.
	 */
	const CHANGED_LEFT = 'changed_left';

	/**
	 * Records read per scan page.
	 */
	const READ_LIMIT = 500;

	/**
	 * @param int      $attachment_id Attachment id.
	 * @param array    $map           Its provider map.
	 * @param string[] $keys          Keys to delete.
	 * @return void
	 */
	public static function record( $attachment_id, array $map, array $keys ) {
		// A run that stopped earlier keeps what it had left: recording again adds to it.
		$earlier = self::find( $attachment_id );
		if ( null !== $earlier && $earlier['connection_id'] === (string) $map['connection_id'] ) {
			$keys = array_merge( $earlier['keys'], $keys );
		}
		self::save(
			array(
				'attachment_id' => (int) $attachment_id,
				'connection_id' => (string) $map['connection_id'],
				'key'           => (string) $map['key'],
				'origin'        => Provider_Map::origin( $map ),
				'kind'          => self::KIND_DELETION,
				'keys'          => array_values( array_unique( array_map( 'strval', $keys ) ) ),
				'changed'       => self::earlier_changed( $earlier, $map ),
				'error'         => '',
			)
		);
	}

	/**
	 * Leave a key in the bucket for good: its object changed since the plugin uploaded it, so it is
	 * no longer the plugin's to delete (decision B). It leaves the keys to delete and is listed in
	 * `changed`, which no automatic run deletes; the scan reports it (reason CHANGED_LEFT).
	 *
	 * @param array  $record Record.
	 * @param string $key    Key.
	 * @return array The record, saved.
	 */
	public static function leave_changed( array $record, $key ) {
		$record['keys']    = array_values( array_diff( $record['keys'], array( (string) $key ) ) );
		$record['changed'] = array_values( array_unique( array_merge( self::changed( $record ), array( (string) $key ) ) ) );
		self::save( $record );
		return $record;
	}

	/**
	 * @param array $record Record.
	 * @return string[] Keys left in the bucket because their object changed.
	 */
	public static function changed( array $record ) {
		return isset( $record['changed'] ) && is_array( $record['changed'] ) ? array_values( array_map( 'strval', $record['changed'] ) ) : array();
	}

	/**
	 * @param array|null $earlier The attachment's record before this one.
	 * @param array      $map     Map of the new record.
	 * @return string[] Changed keys of the earlier record on the same connection, kept in the new one.
	 */
	private static function earlier_changed( $earlier, array $map ) {
		return null !== $earlier && $earlier['connection_id'] === (string) $map['connection_id'] ? $earlier['changed'] : array();
	}

	/**
	 * Record the objects an onload deletes once the attachment has switched to its local files.
	 *
	 * Replaces any earlier record: an older one (from a delete from bucket that
	 * WordPress refused) may name adopted objects, which onload never deletes.
	 *
	 * @param int      $attachment_id Attachment id.
	 * @param array    $map           Its provider map (still present).
	 * @param string[] $keys          Keys to delete; none clears the record.
	 * @return void
	 */
	public static function record_onload( $attachment_id, array $map, array $keys ) {
		self::save(
			array(
				'attachment_id' => (int) $attachment_id,
				'connection_id' => (string) $map['connection_id'],
				'key'           => (string) $map['key'],
				'origin'        => Provider_Map::origin( $map ),
				'kind'          => self::KIND_ONLOAD,
				'keys'          => array_values( array_unique( array_map( 'strval', $keys ) ) ),
				// Changed objects an earlier run left stay listed: only an explicit request removes them.
				'changed'       => self::earlier_changed( self::find( $attachment_id ), $map ),
				'error'         => '',
			)
		);
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return array|null
	 */
	public static function find( $attachment_id ) {
		if ( ! function_exists( 'get_option' ) ) {
			return null;
		}
		$record = get_option( self::OPTION_PREFIX . (int) $attachment_id, null );
		if ( ! is_array( $record ) || empty( $record['connection_id'] ) || ! isset( $record['keys'] ) || ! is_array( $record['keys'] ) ) {
			return null;
		}
		return array(
			'attachment_id' => (int) $attachment_id,
			'connection_id' => (string) $record['connection_id'],
			'key'           => isset( $record['key'] ) ? (string) $record['key'] : '',
			'origin'        => Provider_Map::origin( $record ),
			'kind'          => isset( $record['kind'] ) && self::KIND_ONLOAD === $record['kind'] ? self::KIND_ONLOAD : self::KIND_DELETION,
			'keys'          => array_values( array_map( 'strval', $record['keys'] ) ),
			'changed'       => self::changed( $record ),
			'error'         => isset( $record['error'] ) ? (string) $record['error'] : '',
		);
	}

	/**
	 * @param array $record Record (keys: what is left to delete; changed: what is left in the bucket for good).
	 * @return void
	 */
	public static function save( array $record ) {
		if ( array() === $record['keys'] && array() === self::changed( $record ) ) {
			self::clear( $record['attachment_id'] );
			return;
		}
		if ( function_exists( 'update_option' ) ) {
			update_option( self::OPTION_PREFIX . (int) $record['attachment_id'], $record, false );
		}
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return void
	 */
	public static function clear( $attachment_id ) {
		if ( function_exists( 'delete_option' ) ) {
			delete_option( self::OPTION_PREFIX . (int) $attachment_id );
		}
	}

	/**
	 * Note that a record waits for a finisher that is not registered.
	 *
	 * @return void
	 */
	public static function mark_waiting() {
		if ( function_exists( 'update_option' ) ) {
			update_option( self::WAITING_OPTION, 1, true );
		}
	}

	/**
	 * @return bool Whether a record was written while nothing could finish it, and no drain has run since.
	 */
	public static function is_waiting() {
		return function_exists( 'get_option' ) && 1 === (int) get_option( self::WAITING_OPTION, 0 );
	}

	/**
	 * @return void
	 */
	public static function clear_waiting() {
		if ( function_exists( 'delete_option' ) ) {
			delete_option( self::WAITING_OPTION );
		}
	}

	/**
	 * @param string $connection_id Connection id.
	 * @return int Attachments with objects left to delete on the connection (of the first READ_LIMIT records);
	 *         objects only left in the bucket because they changed do not count, no run would delete them.
	 */
	public static function count_for_connection( $connection_id ) {
		$count = 0;
		foreach ( self::attachment_ids() as $attachment_id ) {
			$record = self::find( $attachment_id );
			if ( null !== $record && (string) $connection_id === $record['connection_id'] && array() !== $record['keys'] ) {
				++$count;
			}
		}
		return $count;
	}

	/**
	 * Keys no new file may take on a connection (Destination_Key): every key a record still names, to
	 * delete or left changed. A DELETE that applied but whose answer was lost leaves its key here with
	 * no object behind it, and finishing the record would delete whatever took it (ticket 29). The
	 * attachment's own record counts too: its finishers leave only other attachments' keys.
	 *
	 * @param string $connection_id Connection id.
	 * @return string[]
	 */
	public static function reserved_keys( $connection_id ) {
		$keys  = array();
		$after = 0;
		do {
			// Every page: a reservation that stopped at READ_LIMIT records would give the rest away.
			$ids       = self::attachment_ids( $after );
			$more_left = self::READ_LIMIT === count( $ids );
			$keys      = array_merge( $keys, self::recorded_keys( $ids, $connection_id ) );
			$after     = $more_left ? (int) end( $ids ) : $after;
		} while ( $more_left );
		return array_values( array_unique( $keys ) );
	}

	/**
	 * @param int[]  $attachment_ids Attachments with a record.
	 * @param string $connection_id  Connection id.
	 * @return string[] Keys their records on the connection name, to delete or left changed.
	 */
	private static function recorded_keys( array $attachment_ids, $connection_id ) {
		$keys = array();
		foreach ( $attachment_ids as $attachment_id ) {
			$record = self::find( $attachment_id );
			if ( null !== $record && (string) $connection_id === $record['connection_id'] ) {
				$keys = array_merge( $keys, $record['keys'], $record['changed'] );
			}
		}
		return $keys;
	}

	/**
	 * Attachments with objects left to delete.
	 *
	 * @param int $after Only ids above this one.
	 * @return int[] Ascending, at most READ_LIMIT.
	 */
	public static function attachment_ids( $after = 0 ) {
		global $wpdb;
		if ( ! isset( $wpdb ) || ! isset( $wpdb->options ) ) {
			return array();
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Options have no API to list names by prefix; one bounded read for the scan.
		$names = $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s", $wpdb->esc_like( self::OPTION_PREFIX ) . '%' ) );
		$ids   = array();
		foreach ( is_array( $names ) ? $names : array() as $name ) {
			$id = (int) substr( (string) $name, strlen( self::OPTION_PREFIX ) );
			if ( $id > (int) $after ) {
				$ids[] = $id;
			}
		}
		sort( $ids, SORT_NUMERIC );
		return array_slice( $ids, 0, self::READ_LIMIT );
	}
}
