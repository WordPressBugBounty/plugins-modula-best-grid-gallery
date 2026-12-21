<?php
/**
 * In-memory term reader for HappyFiles importer tests.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Class In_Memory_Importer_Term_Reader
 */
final class In_Memory_Importer_Term_Reader implements Importer_Term_Reader {

	/**
	 * @var array<int, array{term_id:int,name:string,parent:int}>
	 */
	private $terms;

	/**
	 * @var array<int, int[]>
	 */
	private $objects_by_term;

	/**
	 * @param array<int, array{term_id:int,name:string,parent:int}> $terms           Terms.
	 * @param array<int, int[]>                                     $objects_by_term Objects per term.
	 */
	public function __construct( array $terms, array $objects_by_term = array() ) {
		$this->terms           = $terms;
		$this->objects_by_term = $objects_by_term;
	}

	/**
	 * {@inheritdoc}
	 */
	public function taxonomy_has_terms( $taxonomy ) {
		unset( $taxonomy );
		return count( $this->terms ) > 0;
	}

	/**
	 * {@inheritdoc}
	 */
	public function terms( $taxonomy ) {
		unset( $taxonomy );
		return $this->terms;
	}

	/**
	 * {@inheritdoc}
	 */
	public function object_ids_for_term( $taxonomy, $term_id ) {
		unset( $taxonomy );
		$term_id = (int) $term_id;
		return isset( $this->objects_by_term[ $term_id ] ) ? array_map( 'intval', $this->objects_by_term[ $term_id ] ) : array();
	}
}
