<?php
/**
 * WordPress attachment foldable object provider.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Objects;

defined( 'ABSPATH' ) || exit;

/**
 * Class Wp_Attachment_Object_Provider
 */
final class Wp_Attachment_Object_Provider implements Foldable_Object_Provider {

	/**
	 * {@inheritdoc}
	 */
	public function list_objects( $object_type = 'attachment' ) {
		if ( 'attachment' !== $object_type ) {
			return array();
		}

		if ( ! function_exists( 'get_posts' ) ) {
			return array();
		}

		$ids = get_posts(
			array(
				'post_type'      => 'attachment',
				'post_status'    => 'inherit',
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'orderby'        => 'ID',
				'order'          => 'ASC',
			)
		);

		if ( ! is_array( $ids ) ) {
			return array();
		}

		$out = array();
		foreach ( $ids as $id ) {
			$out[] = array(
				'object_id'   => (int) $id,
				'object_type' => 'attachment',
			);
		}
		return $out;
	}

	/**
	 * {@inheritdoc}
	 */
	public function count_objects( $object_type = 'attachment' ) {
		if ( 'attachment' !== $object_type ) {
			return 0;
		}

		global $wpdb;
		if ( ! isset( $wpdb ) || ! is_object( $wpdb ) || ! isset( $wpdb->posts ) ) {
			return count( $this->list_objects( $object_type ) );
		}

		$count = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(ID) FROM {$wpdb->posts} WHERE post_type = %s AND post_status = %s",
				'attachment',
				'inherit'
			)
		);

		return (int) $count;
	}

	/**
	 * {@inheritdoc}
	 */
	public function count_objects_not_in( array $object_ids, $object_type = 'attachment' ) {
		if ( 'attachment' !== $object_type ) {
			return 0;
		}

		$ids = array();
		foreach ( $object_ids as $object_id ) {
			$object_id = (int) $object_id;
			if ( $object_id > 0 ) {
				$ids[ $object_id ] = $object_id;
			}
		}
		$ids = array_values( $ids );

		if ( empty( $ids ) ) {
			return $this->count_objects( $object_type );
		}

		global $wpdb;
		if ( ! isset( $wpdb ) || ! is_object( $wpdb ) || ! isset( $wpdb->posts ) ) {
			$excluded = array_fill_keys( $ids, true );
			$count    = 0;
			foreach ( $this->list_objects( $object_type ) as $row ) {
				if ( isset( $excluded[ (int) $row['object_id'] ] ) ) {
					continue;
				}
				++$count;
			}
			return $count;
		}

		$placeholders = implode( ',', array_fill( 0, count( $ids ), '%d' ) );
		$sql          = "SELECT COUNT(ID) FROM {$wpdb->posts} WHERE post_type = %s AND post_status = %s AND ID NOT IN ({$placeholders})";
		$args         = array_merge( array( 'attachment', 'inherit' ), $ids );
		$count        = $wpdb->get_var( $wpdb->prepare( $sql, $args ) ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared -- placeholders built from count of ids.

		return (int) $count;
	}

	/**
	 * {@inheritdoc}
	 */
	public function existing_object_ids( array $object_ids, $object_type = 'attachment' ) {
		$ids = array();
		foreach ( $object_ids as $object_id ) {
			$object_id = (int) $object_id;
			if ( $object_id > 0 ) {
				$ids[ $object_id ] = $object_id;
			}
		}
		if ( 'attachment' !== $object_type || array() === $ids || ! function_exists( 'get_posts' ) ) {
			return array();
		}

		$found = get_posts(
			array(
				'post_type'      => 'attachment',
				'post_status'    => 'inherit',
				'post__in'       => array_values( $ids ),
				'posts_per_page' => count( $ids ),
				'fields'         => 'ids',
				'no_found_rows'  => true,
			)
		);
		$found = is_array( $found ) ? array_flip( array_map( 'intval', $found ) ) : array();
		return array_values( array_intersect_key( $ids, $found ) );
	}
}
