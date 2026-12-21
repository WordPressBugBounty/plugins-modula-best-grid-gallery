<?php
/**
 * Attachment clipboard (cut / copy / paste).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Attachments;

use WPChill\Folders\Memberships\Membership_Service;

defined( 'ABSPATH' ) || exit;

/**
 * Class Clipboard_Service
 */
final class Clipboard_Service {

	/**
	 * @var array{mode:string,attachment_ids:int[]}
	 */
	private $state = array(
		'mode'           => 'idle',
		'attachment_ids' => array(),
	);

	/**
	 * @param array{mode?:string,attachment_ids?:int[]} $state Optional seed.
	 */
	public function __construct( array $state = array() ) {
		if ( $state ) {
			$this->state = $this->normalize( $state );
		}
	}

	/**
	 * @return array{mode:string,attachment_ids:int[]}
	 */
	public function state() {
		return $this->state;
	}

	/**
	 * @param array $input attachment_ids.
	 * @return array{mode:string,attachment_ids:int[]}
	 */
	public function cut( array $input ) {
		$ids         = $this->normalize_ids( isset( $input['attachment_ids'] ) ? $input['attachment_ids'] : array() );
		$this->state = array(
			'mode'           => 'cut',
			'attachment_ids' => $ids,
		);
		return $this->state;
	}

	/**
	 * @param array $input attachment_ids.
	 * @return array{mode:string,attachment_ids:int[]}
	 */
	public function copy( array $input ) {
		$ids         = $this->normalize_ids( isset( $input['attachment_ids'] ) ? $input['attachment_ids'] : array() );
		$this->state = array(
			'mode'           => 'copy',
			'attachment_ids' => $ids,
		);
		return $this->state;
	}

	/**
	 * @return array{mode:string,attachment_ids:int[]}
	 */
	public function clear() {
		$this->state = array(
			'mode'           => 'idle',
			'attachment_ids' => array(),
		);
		return $this->state;
	}

	/**
	 * Paste into a folder (cut = move membership; copy = duplicate + assign).
	 *
	 * @param array               $input        folder_id.
	 * @param File_Ops_Service    $ops          File ops.
	 * @param Membership_Service  $memberships  Memberships.
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function paste( array $input, File_Ops_Service $ops, Membership_Service $memberships ) {
		$folder_id = isset( $input['folder_id'] ) ? (int) $input['folder_id'] : 0;
		if ( $folder_id <= 0 ) {
			return $this->error( 'wpchill_folders_invalid_paste', 'folder_id is required.' );
		}
		if ( 'idle' === $this->state['mode'] || empty( $this->state['attachment_ids'] ) ) {
			return $this->error( 'wpchill_folders_clipboard_empty', 'Clipboard is empty.' );
		}

		$mode = $this->state['mode'];
		$ids  = $this->state['attachment_ids'];
		$out  = array(
			'mode'           => $mode,
			'folder_id'      => $folder_id,
			'moved'          => 0,
			'duplicated'     => 0,
			'attachment_ids' => array(),
		);

		if ( 'cut' === $mode ) {
			foreach ( $ids as $attachment_id ) {
				$result = $memberships->assign(
					array(
						'folder_id'   => $folder_id,
						'object_id'   => $attachment_id,
						'object_type' => 'attachment',
					)
				);
				if ( $this->is_error( $result ) ) {
					return $result;
				}
				++$out['moved'];
				$out['attachment_ids'][] = $attachment_id;
			}
			$this->clear();
			return $out;
		}

		foreach ( $ids as $attachment_id ) {
			$result = $ops->duplicate(
				array(
					'attachment_id' => $attachment_id,
					'folder_id'     => $folder_id,
				)
			);
			if ( $this->is_error( $result ) ) {
				return $result;
			}
			++$out['duplicated'];
			$out['attachment_ids'][] = (int) $result['attachment_id'];
		}
		$this->clear();
		return $out;
	}

	/**
	 * Persistable snapshot (user meta).
	 *
	 * @return array{mode:string,attachment_ids:int[]}
	 */
	public function export() {
		return $this->state;
	}

	/**
	 * @param array $state State.
	 * @return void
	 */
	public function import( array $state ) {
		$this->state = $this->normalize( $state );
	}

	/**
	 * @param array $state State.
	 * @return array{mode:string,attachment_ids:int[]}
	 */
	private function normalize( array $state ) {
		$mode = isset( $state['mode'] ) ? (string) $state['mode'] : 'idle';
		if ( ! in_array( $mode, array( 'idle', 'cut', 'copy' ), true ) ) {
			$mode = 'idle';
		}
		return array(
			'mode'           => $mode,
			'attachment_ids' => $this->normalize_ids( isset( $state['attachment_ids'] ) ? $state['attachment_ids'] : array() ),
		);
	}

	/**
	 * @param mixed $ids Ids.
	 * @return int[]
	 */
	private function normalize_ids( $ids ) {
		if ( ! is_array( $ids ) ) {
			return array();
		}
		$out = array();
		foreach ( $ids as $id ) {
			$id = (int) $id;
			if ( $id > 0 ) {
				$out[ $id ] = $id;
			}
		}
		return array_values( $out );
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
	 * @return \WP_Error|array
	 */
	private function error( $code, $message, $status = 400 ) {
		if ( class_exists( '\WP_Error', false ) ) {
			return new \WP_Error( $code, $message, array( 'status' => $status ) );
		}
		return array(
			'code'    => $code,
			'message' => $message,
			'data'    => array( 'status' => $status ),
		);
	}
}
