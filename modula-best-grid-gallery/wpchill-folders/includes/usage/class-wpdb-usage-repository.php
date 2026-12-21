<?php
/**
 * wpdb-backed attachment usage store.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Usage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Wpdb_Usage_Repository
 */
final class Wpdb_Usage_Repository implements Usage_Repository {

	/**
	 * @return string
	 */
	private function table() {
		global $wpdb;
		return $wpdb->prefix . 'wpchill_attachment_usage';
	}

	/**
	 * {@inheritdoc}
	 */
	public function replace_for_post( $post_id, array $rows ) {
		global $wpdb;

		$post_id = (int) $post_id;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->delete( $this->table(), array( 'post_id' => $post_id ), array( '%d' ) );

		foreach ( $rows as $row ) {
			$attachment_id = isset( $row['attachment_id'] ) ? (int) $row['attachment_id'] : 0;
			$context       = isset( $row['context'] ) ? sanitize_key( (string) $row['context'] ) : '';
			if ( $attachment_id <= 0 || '' === $context ) {
				continue;
			}
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery
			$wpdb->replace(
				$this->table(),
				array(
					'post_id'       => $post_id,
					'attachment_id' => $attachment_id,
					'context'       => $context,
				),
				array( '%d', '%d', '%s' )
			);
		}
	}

	/**
	 * {@inheritdoc}
	 */
	public function count_for_attachment( $attachment_id ) {
		global $wpdb;

		$attachment_id = (int) $attachment_id;
		$table         = $this->table();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$table} WHERE attachment_id = %d",
				$attachment_id
			)
		);
	}

	/**
	 * {@inheritdoc}
	 */
	public function list_for_attachment( $attachment_id ) {
		global $wpdb;

		$attachment_id = (int) $attachment_id;
		$table         = $this->table();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT post_id, context FROM {$table} WHERE attachment_id = %d ORDER BY post_id ASC",
				$attachment_id
			),
			ARRAY_A
		);

		if ( ! is_array( $rows ) ) {
			return array();
		}

		$out = array();
		foreach ( $rows as $row ) {
			$out[] = array(
				'post_id' => (int) $row['post_id'],
				'context' => (string) $row['context'],
			);
		}
		return $out;
	}

	/**
	 * {@inheritdoc}
	 */
	public function has_usage( $attachment_id ) {
		return $this->count_for_attachment( $attachment_id ) > 0;
	}

	/**
	 * {@inheritdoc}
	 */
	public function post_ids_for_attachment( $attachment_id ) {
		$ids = array();
		foreach ( $this->list_for_attachment( $attachment_id ) as $row ) {
			$ids[ (int) $row['post_id'] ] = true;
		}
		return array_map( 'intval', array_keys( $ids ) );
	}
}
