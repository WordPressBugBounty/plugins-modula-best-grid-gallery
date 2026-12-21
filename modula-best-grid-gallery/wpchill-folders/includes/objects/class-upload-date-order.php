<?php
/**
 * Newest-first order for attachment rows, as the Media Library shows them.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Objects;

defined( 'ABSPATH' ) || exit;

/**
 * Class Upload_Date_Order
 *
 * Only views that ask for it use this order (the Folders workspace). Other
 * readers of the same listings (a host that follows a media folder, transfers, offload)
 * keep the id order they were built on.
 */
final class Upload_Date_Order {

	/**
	 * Upload date lookup override (tests): int[] ids => array<int,string> id => 'Y-m-d H:i:s'.
	 *
	 * @var callable|null
	 */
	private static $upload_dates = null;

	/**
	 * @param callable|null $lookup Upload date lookup, or null for the posts table.
	 * @return void
	 */
	public static function set_upload_dates( $lookup ) {
		self::$upload_dates = is_callable( $lookup ) ? $lookup : null;
	}

	/**
	 * Rows newest upload first; the higher id first on the same date.
	 *
	 * A row whose date is unknown goes after the dated ones, higher id first.
	 *
	 * @param array[] $rows Rows with object_id.
	 * @return array[] The same rows, reordered.
	 */
	public static function newest_first( array $rows ) {
		$ids = array();
		foreach ( $rows as $row ) {
			$ids[] = (int) $row['object_id'];
		}
		$dates = self::upload_dates( $ids );

		usort(
			$rows,
			static function ( $a, $b ) use ( $dates ) {
				$a_id   = (int) $a['object_id'];
				$b_id   = (int) $b['object_id'];
				$a_date = isset( $dates[ $a_id ] ) ? (string) $dates[ $a_id ] : '';
				$b_date = isset( $dates[ $b_id ] ) ? (string) $dates[ $b_id ] : '';
				if ( $a_date !== $b_date ) {
					return strcmp( $b_date, $a_date );
				}
				return $b_id <=> $a_id;
			}
		);

		return $rows;
	}

	/**
	 * @param int[] $ids Object ids.
	 * @return array<int,string> id => post_date.
	 */
	private static function upload_dates( array $ids ) {
		if ( null !== self::$upload_dates ) {
			return (array) call_user_func( self::$upload_dates, $ids );
		}

		$ids = array_values( array_unique( array_filter( $ids ) ) );
		global $wpdb;
		if ( empty( $ids ) || ! isset( $wpdb ) || ! is_object( $wpdb ) || ! isset( $wpdb->posts ) ) {
			return array();
		}

		$placeholders = implode( ',', array_fill( 0, count( $ids ), '%d' ) );
		$sql          = "SELECT ID, post_date FROM {$wpdb->posts} WHERE ID IN ({$placeholders})";
		$results      = $wpdb->get_results( $wpdb->prepare( $sql, $ids ), ARRAY_A ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared,WordPress.DB.DirectDatabaseQuery -- placeholders built from count of ids.
		if ( ! is_array( $results ) ) {
			return array();
		}

		$dates = array();
		foreach ( $results as $result ) {
			$dates[ (int) $result['ID'] ] = (string) $result['post_date'];
		}
		return $dates;
	}
}
