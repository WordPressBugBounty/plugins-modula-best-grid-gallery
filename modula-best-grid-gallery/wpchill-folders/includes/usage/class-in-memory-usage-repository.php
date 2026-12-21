<?php
/**
 * In-memory attachment usage store (tests).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Usage;

defined( 'ABSPATH' ) || exit;

/**
 * Class In_Memory_Usage_Repository
 */
final class In_Memory_Usage_Repository implements Usage_Repository {

	/**
	 * @var array[] Rows keyed by "post_id|attachment_id|context".
	 */
	private $rows = array();

	/**
	 * {@inheritdoc}
	 */
	public function replace_for_post( $post_id, array $rows ) {
		$post_id = (int) $post_id;
		foreach ( array_keys( $this->rows ) as $key ) {
			if ( 0 === strpos( $key, $post_id . '|' ) ) {
				unset( $this->rows[ $key ] );
			}
		}
		foreach ( $rows as $row ) {
			$attachment_id = isset( $row['attachment_id'] ) ? (int) $row['attachment_id'] : 0;
			$context       = isset( $row['context'] ) ? (string) $row['context'] : '';
			if ( $attachment_id <= 0 || '' === $context ) {
				continue;
			}
			$key               = $post_id . '|' . $attachment_id . '|' . $context;
			$this->rows[ $key ] = array(
				'post_id'       => $post_id,
				'attachment_id' => $attachment_id,
				'context'       => $context,
			);
		}
	}

	/**
	 * {@inheritdoc}
	 */
	public function count_for_attachment( $attachment_id ) {
		return count( $this->list_for_attachment( $attachment_id ) );
	}

	/**
	 * {@inheritdoc}
	 */
	public function list_for_attachment( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		$out           = array();
		foreach ( $this->rows as $row ) {
			if ( (int) $row['attachment_id'] === $attachment_id ) {
				$out[] = array(
					'post_id' => (int) $row['post_id'],
					'context' => (string) $row['context'],
				);
			}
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
