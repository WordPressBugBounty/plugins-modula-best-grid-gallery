<?php
/**
 * Read taxonomy terms + object relationships (HappyFiles).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Importer_Term_Reader
 */
interface Importer_Term_Reader {

	/**
	 * @param string $taxonomy Taxonomy.
	 * @return bool
	 */
	public function taxonomy_has_terms( $taxonomy );

	/**
	 * @param string $taxonomy Taxonomy.
	 * @return array<int, array{term_id:int,name:string,parent:int}>
	 */
	public function terms( $taxonomy );

	/**
	 * @param string $taxonomy Taxonomy.
	 * @param int    $term_id  Term id.
	 * @return int[] Object ids.
	 */
	public function object_ids_for_term( $taxonomy, $term_id );
}
