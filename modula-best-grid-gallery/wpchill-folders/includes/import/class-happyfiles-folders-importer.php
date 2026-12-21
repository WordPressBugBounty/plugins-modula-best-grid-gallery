<?php
/**
 * HappyFiles → media folders (one-way read of happyfiles_category).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Class Happyfiles_Folders_Importer
 */
final class Happyfiles_Folders_Importer implements Folders_Importer {

	const TAXONOMY = 'happyfiles_category';

	/**
	 * @var Importer_Term_Reader
	 */
	private $terms;

	/**
	 * @param Importer_Term_Reader $terms Term reader.
	 */
	public function __construct( Importer_Term_Reader $terms ) {
		$this->terms = $terms;
	}

	/**
	 * {@inheritdoc}
	 */
	public function id() {
		return 'happyfiles';
	}

	/**
	 * {@inheritdoc}
	 */
	public function label() {
		return 'HappyFiles';
	}

	/**
	 * {@inheritdoc}
	 */
	public function is_available() {
		return $this->terms->taxonomy_has_terms( self::TAXONOMY );
	}

	/**
	 * {@inheritdoc}
	 */
	public function preview() {
		return $this->present_preview( $this->snapshot() );
	}

	/**
	 * {@inheritdoc}
	 */
	public function snapshot() {
		$raw     = $this->terms->terms( self::TAXONOMY );
		$folders = array();
		foreach ( $raw as $row ) {
			$id     = isset( $row['term_id'] ) ? (int) $row['term_id'] : 0;
			$parent = isset( $row['parent'] ) ? (int) $row['parent'] : 0;
			if ( $id <= 0 ) {
				continue;
			}
			$folders[] = array(
				'source_id'        => $id,
				'name'             => isset( $row['name'] ) ? (string) $row['name'] : '',
				'parent_source_id' => $parent > 0 ? $parent : null,
			);
		}

		usort(
			$folders,
			static function ( $a, $b ) {
				return $a['source_id'] <=> $b['source_id'];
			}
		);

		// Exclusive media folder location: first term wins when an object has many.
		$memberships = array();
		$seen        = array();
		foreach ( $folders as $folder ) {
			foreach ( $this->terms->object_ids_for_term( self::TAXONOMY, (int) $folder['source_id'] ) as $object_id ) {
				$object_id = (int) $object_id;
				if ( $object_id <= 0 || isset( $seen[ $object_id ] ) ) {
					continue;
				}
				$seen[ $object_id ] = true;
				$memberships[]      = array(
					'object_id'        => $object_id,
					'source_folder_id' => (int) $folder['source_id'],
				);
			}
		}

		return array(
			'folders'     => $folders,
			'memberships' => $memberships,
		);
	}

	/**
	 * @param array $snap Snapshot.
	 * @return array
	 */
	private function present_preview( array $snap ) {
		$raw_counts = array();
		foreach ( $snap['folders'] as $folder ) {
			$raw_counts[ (int) $folder['source_id'] ] = count(
				$this->terms->object_ids_for_term( self::TAXONOMY, (int) $folder['source_id'] )
			);
		}

		$folders = array();
		foreach ( $snap['folders'] as $folder ) {
			$folders[] = array(
				'source_id'        => (int) $folder['source_id'],
				'name'             => (string) $folder['name'],
				'parent_source_id' => $folder['parent_source_id'],
				'member_count'     => isset( $raw_counts[ (int) $folder['source_id'] ] ) ? (int) $raw_counts[ (int) $folder['source_id'] ] : 0,
			);
		}

		return array(
			'id'               => $this->id(),
			'label'            => $this->label(),
			'available'        => $this->is_available(),
			'folder_count'     => count( $folders ),
			'membership_count' => count( $snap['memberships'] ),
			'folders'          => $folders,
		);
	}
}
