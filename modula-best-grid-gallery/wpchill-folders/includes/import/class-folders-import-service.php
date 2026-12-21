<?php
/**
 * Detect / preview / apply Folders importers.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

use WPChill\Folders\Folders\Folder_Service;
use WPChill\Folders\Memberships\Membership_Service;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folders_Import_Service
 */
final class Folders_Import_Service {

	/**
	 * @var Folders_Importer[]
	 */
	private $importers;

	/**
	 * @var Folder_Service
	 */
	private $folders;

	/**
	 * @var Membership_Service
	 */
	private $memberships;

	/**
	 * @param Folders_Importer[] $importers   Importers.
	 * @param Folder_Service     $folders     Folder service.
	 * @param Membership_Service $memberships Membership service.
	 */
	public function __construct( array $importers, Folder_Service $folders, Membership_Service $memberships ) {
		$this->importers   = $importers;
		$this->folders     = $folders;
		$this->memberships = $memberships;
	}

	/**
	 * @return array<int, array{id:string,label:string,available:bool}>
	 */
	public function list_importers() {
		$list = array();
		foreach ( $this->importers as $importer ) {
			$list[] = array(
				'id'        => $importer->id(),
				'label'     => $importer->label(),
				'available' => $importer->is_available(),
			);
		}
		return $list;
	}

	/**
	 * Each importer's label by its id, without reading any source data.
	 *
	 * @return array<string, string>
	 */
	public function labels() {
		$labels = array();
		foreach ( $this->importers as $importer ) {
			$labels[ $importer->id() ] = $importer->label();
		}
		return $labels;
	}

	/**
	 * @param string $id Importer id.
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function preview( $id ) {
		$importer = $this->find( $id );
		if ( null === $importer ) {
			return $this->error( 'wpchill_folders_importer_not_found', 'Folders importer not found.', 404 );
		}
		if ( ! $importer->is_available() ) {
			return $this->error( 'wpchill_folders_importer_unavailable', 'No source data for this Folders importer.', 404 );
		}
		return $importer->preview();
	}

	/**
	 * @param string $id Importer id.
	 * @return array{folders_created:int,memberships_assigned:int,skipped_objects:int}|\WP_Error|array{code:string,message:string}
	 */
	public function apply( $id ) {
		$importer = $this->find( $id );
		if ( null === $importer ) {
			return $this->error( 'wpchill_folders_importer_not_found', 'Folders importer not found.', 404 );
		}
		if ( ! $importer->is_available() ) {
			return $this->error( 'wpchill_folders_importer_unavailable', 'No source data for this Folders importer.', 404 );
		}

		$snap     = $importer->snapshot();
		$id_map   = array();
		$created  = 0;
		$folders  = $this->order_folders_parents_first( $snap['folders'] );

		foreach ( $folders as $folder ) {
			$source_id = (int) $folder['source_id'];
			$parent_id = null;
			if ( null !== $folder['parent_source_id'] && isset( $id_map[ (int) $folder['parent_source_id'] ] ) ) {
				$parent_id = (int) $id_map[ (int) $folder['parent_source_id'] ];
			}

			$result = $this->folders->create(
				array(
					'name'      => (string) $folder['name'],
					'parent_id' => $parent_id,
				)
			);

			if ( $this->is_error( $result ) ) {
				return $result;
			}

			$id_map[ $source_id ] = (int) $result['id'];
			++$created;
		}

		$assigned = 0;
		$skipped  = 0;
		foreach ( $snap['memberships'] as $row ) {
			$source_folder = (int) $row['source_folder_id'];
			$object_id     = (int) $row['object_id'];
			if ( ! isset( $id_map[ $source_folder ] ) || $object_id <= 0 ) {
				++$skipped;
				continue;
			}

			$result = $this->memberships->assign(
				array(
					'folder_id'   => (int) $id_map[ $source_folder ],
					'object_id'   => $object_id,
					'object_type' => 'attachment',
				)
			);

			if ( $this->is_error( $result ) ) {
				++$skipped;
				continue;
			}
			++$assigned;
		}

		return array(
			'folders_created'       => $created,
			'memberships_assigned'  => $assigned,
			'skipped_objects'       => $skipped,
		);
	}

	/**
	 * @param string $id Importer id.
	 * @return Folders_Importer|null
	 */
	private function find( $id ) {
		$id = (string) $id;
		foreach ( $this->importers as $importer ) {
			if ( $importer->id() === $id ) {
				return $importer;
			}
		}
		return null;
	}

	/**
	 * @param array $folders Folder rows.
	 * @return array
	 */
	private function order_folders_parents_first( array $folders ) {
		$by_id = array();
		foreach ( $folders as $folder ) {
			$by_id[ (int) $folder['source_id'] ] = $folder;
		}

		$ordered = array();
		$visited = array();

		$visit = function ( $id ) use ( &$visit, &$by_id, &$ordered, &$visited ) {
			$id = (int) $id;
			if ( isset( $visited[ $id ] ) || ! isset( $by_id[ $id ] ) ) {
				return;
			}
			$visited[ $id ] = true;
			$parent         = $by_id[ $id ]['parent_source_id'];
			if ( null !== $parent ) {
				$visit( (int) $parent );
			}
			$ordered[] = $by_id[ $id ];
		};

		foreach ( $folders as $folder ) {
			$visit( (int) $folder['source_id'] );
		}

		return $ordered;
	}

	/**
	 * @param mixed $value Value.
	 * @return bool
	 */
	private function is_error( $value ) {
		if ( is_object( $value ) && is_a( $value, 'WP_Error' ) ) {
			return true;
		}
		return is_array( $value ) && isset( $value['code'], $value['message'] );
	}

	/**
	 * @param string $code    Code.
	 * @param string $message Message.
	 * @param int    $status  Status.
	 * @return array|\WP_Error
	 */
	private function error( $code, $message, $status = 400 ) {
		if ( class_exists( 'WP_Error' ) ) {
			return new \WP_Error( $code, $message, array( 'status' => $status ) );
		}
		return array(
			'code'    => $code,
			'message' => $message,
			'data'    => array( 'status' => $status ),
		);
	}
}
