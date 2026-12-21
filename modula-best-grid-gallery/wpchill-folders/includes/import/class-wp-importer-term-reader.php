<?php
/**
 * WordPress term reader for HappyFiles Folders importer.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Class Wp_Importer_Term_Reader
 */
final class Wp_Importer_Term_Reader implements Importer_Term_Reader {

	/**
	 * {@inheritdoc}
	 */
	public function taxonomy_has_terms( $taxonomy ) {
		if ( ! function_exists( 'get_terms' ) ) {
			return false;
		}

		$terms = get_terms(
			array(
				'taxonomy'   => (string) $taxonomy,
				'hide_empty' => false,
				'number'     => 1,
				'fields'     => 'ids',
			)
		);

		return ! is_wp_error( $terms ) && is_array( $terms ) && count( $terms ) > 0;
	}

	/**
	 * {@inheritdoc}
	 */
	public function terms( $taxonomy ) {
		if ( ! function_exists( 'get_terms' ) ) {
			return array();
		}

		$terms = get_terms(
			array(
				'taxonomy'   => (string) $taxonomy,
				'hide_empty' => false,
				'number'     => 0,
			)
		);

		if ( is_wp_error( $terms ) || ! is_array( $terms ) ) {
			return array();
		}

		$out = array();
		foreach ( $terms as $term ) {
			$out[] = array(
				'term_id' => (int) $term->term_id,
				'name'    => (string) $term->name,
				'parent'  => (int) $term->parent,
			);
		}
		return $out;
	}

	/**
	 * {@inheritdoc}
	 */
	public function object_ids_for_term( $taxonomy, $term_id ) {
		if ( ! function_exists( 'get_objects_in_term' ) ) {
			return array();
		}

		$ids = get_objects_in_term( (int) $term_id, (string) $taxonomy );
		if ( is_wp_error( $ids ) || ! is_array( $ids ) ) {
			return array();
		}

		return array_map( 'intval', $ids );
	}
}
