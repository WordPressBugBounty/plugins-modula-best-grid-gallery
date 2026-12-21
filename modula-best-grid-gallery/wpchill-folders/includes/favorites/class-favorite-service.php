<?php
/**
 * Favorite application service (REST façade).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Favorites;

defined( 'ABSPATH' ) || exit;

/**
 * Class Favorite_Service
 */
final class Favorite_Service {

	/**
	 * @var Favorite_Repository
	 */
	private $favorites;

	/**
	 * @param Favorite_Repository $favorites Favorite store.
	 */
	public function __construct( Favorite_Repository $favorites ) {
		$this->favorites = $favorites;
	}

	/**
	 * @param array $input object_id, object_type (optional).
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function star( array $input ) {
		$object_id   = isset( $input['object_id'] ) ? (int) $input['object_id'] : 0;
		$object_type = isset( $input['object_type'] ) ? (string) $input['object_type'] : 'attachment';

		if ( $object_id <= 0 ) {
			return $this->error( 'wpchill_folders_invalid_favorite', 'object_id is required.' );
		}

		$this->favorites->star( $object_id, $object_type );

		return $this->present( $object_id, $object_type, true );
	}

	/**
	 * @param array $input object_id, object_type (optional).
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function unstar( array $input ) {
		$object_id   = isset( $input['object_id'] ) ? (int) $input['object_id'] : 0;
		$object_type = isset( $input['object_type'] ) ? (string) $input['object_type'] : 'attachment';

		if ( $object_id <= 0 ) {
			return $this->error( 'wpchill_folders_invalid_favorite', 'object_id is required.' );
		}

		$this->favorites->unstar( $object_id, $object_type );

		return $this->present( $object_id, $object_type, false );
	}

	/**
	 * @param string $object_type Object type.
	 * @return array{object_type:string,count:int,favorites:array[]}
	 */
	public function list_payload( $object_type = 'attachment' ) {
		$object_type = (string) $object_type;
		$ids         = $this->favorites->object_ids( $object_type );
		$favorites   = array();
		foreach ( $ids as $object_id ) {
			$favorites[] = $this->present( $object_id, $object_type, true );
		}

		return array(
			'object_type' => $object_type,
			'count'       => count( $favorites ),
			'favorites'   => $favorites,
		);
	}

	/**
	 * @return Favorite_Repository
	 */
	public function repository() {
		return $this->favorites;
	}

	/**
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @param bool   $is_favorite Favorite flag.
	 * @return array
	 */
	private function present( $object_id, $object_type, $is_favorite ) {
		return array(
			'object_id'   => (int) $object_id,
			'object_type' => (string) $object_type,
			'is_favorite' => (bool) $is_favorite,
		);
	}

	/**
	 * @param string $code    Error code.
	 * @param string $message Message.
	 * @param int    $status  HTTP status.
	 * @return \WP_Error|array{code:string,message:string,data?:array}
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
