<?php
/**
 * REST: attachment rename / replace / duplicate / clipboard.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Attachments\Clipboard_Service;
use WPChill\Folders\Attachments\File_Ops_Service;
use WPChill\Folders\Attachments\Wp_Attachment_Gateway;
use WPChill\Folders\Folders\Wpdb_Folder_Repository;
use WPChill\Folders\Memberships\Membership_Service;
use WPChill\Folders\Memberships\Wpdb_Membership_Repository;
use WPChill\Folders\Storage\Offload_Progress;
use WPChill\Folders\Storage\Storage_Records;
use WPChill\Folders\Usage\Usage_Service;

defined( 'ABSPATH' ) || exit;

/**
 * Class File_Ops_Controller
 */
final class File_Ops_Controller {

	const CLIPBOARD_META = 'wpchill_folders_clipboard';

	/**
	 * @var File_Ops_Service|null
	 */
	private static $ops = null;

	/**
	 * @return void
	 */
	public static function register_routes() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		$namespace = WPCHILL_FOLDERS_REST_NAMESPACE;

		register_rest_route(
			$namespace,
			'/attachments/rename',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'rename' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => array(
						'attachment_id' => array(
							'required'          => true,
							'type'              => 'integer',
							'sanitize_callback' => 'absint',
						),
						'filename'      => array(
							'required'          => true,
							'type'              => 'string',
							'sanitize_callback' => 'sanitize_text_field',
						),
					),
				),
			)
		);

		register_rest_route(
			$namespace,
			'/attachments/replace',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'replace' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => array(
						'attachment_id' => array(
							'required'          => true,
							'type'              => 'integer',
							'sanitize_callback' => 'absint',
						),
					),
				),
			)
		);

		register_rest_route(
			$namespace,
			'/attachments/duplicate',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'duplicate' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => array(
						'attachment_id' => array(
							'required'          => true,
							'type'              => 'integer',
							'sanitize_callback' => 'absint',
						),
						'folder_id'     => array(
							'required'          => false,
							'type'              => 'integer',
							'sanitize_callback' => 'absint',
						),
					),
				),
			)
		);

		register_rest_route(
			$namespace,
			'/clipboard',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'get_clipboard' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'set_clipboard' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => array(
						'action'         => array(
							'required' => true,
							'type'     => 'string',
						),
						'attachment_ids' => array(
							'required'          => false,
							'type'              => 'array',
							'sanitize_callback' => array( __CLASS__, 'sanitize_attachment_ids' ),
						),
						'folder_id'      => array(
							'required'          => false,
							'type'              => 'integer',
							'sanitize_callback' => 'absint',
						),
					),
				),
			)
		);
	}

	/**
	 * @return bool|\WP_Error
	 */
	public static function can_manage() {
		return Status_Controller::can_view_status();
	}

	/**
	 * @param mixed $ids Raw ids.
	 * @return int[]
	 */
	public static function sanitize_attachment_ids( $ids ) {
		if ( ! is_array( $ids ) ) {
			return array();
		}
		$out = array();
		foreach ( $ids as $id ) {
			$id = absint( $id );
			if ( $id > 0 ) {
				$out[ $id ] = $id;
			}
		}
		return array_values( $out );
	}

	/**
	 * @return File_Ops_Service
	 */
	public static function ops() {
		if ( null === self::$ops ) {
			self::$ops = new File_Ops_Service(
				new Wp_Attachment_Gateway(),
				Usage_Service::service(),
				self::memberships()
			);
			// Whatever the entitlement: files offloaded while it was on are still on storage.
			self::$ops->set_storage_check( array( __CLASS__, 'is_on_storage' ) );
		}
		return self::$ops;
	}

	/**
	 * Whether an attachment's files are on storage, so rename, replace and duplicate refuse it, and
	 * the workspace shows those actions as unavailable (Objects_Controller).
	 *
	 * @param int $attachment_id Attachment id.
	 * @return bool
	 */
	public static function is_on_storage( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		return Offload_Progress::is_on_storage( Storage_Records::provider_maps()->find_by_attachment( $attachment_id ), $attachment_id );
	}

	/**
	 * @param File_Ops_Service $ops Override.
	 * @return void
	 */
	public static function set_ops( File_Ops_Service $ops ) {
		self::$ops = $ops;
	}

	/**
	 * @return Membership_Service
	 */
	private static function memberships() {
		return new Membership_Service(
			new Wpdb_Membership_Repository(),
			new Wpdb_Folder_Repository(),
			Folder_Scopes::providers()
		);
	}

	/**
	 * @return Clipboard_Service
	 */
	private static function clipboard() {
		$user_id = function_exists( 'get_current_user_id' ) ? (int) get_current_user_id() : 0;
		$stored  = array();
		if ( $user_id > 0 && function_exists( 'get_user_meta' ) ) {
			$raw = get_user_meta( $user_id, self::CLIPBOARD_META, true );
			if ( is_array( $raw ) ) {
				$stored = $raw;
			}
		}
		return new Clipboard_Service( $stored );
	}

	/**
	 * @param Clipboard_Service $clipboard Clipboard.
	 * @return void
	 */
	private static function persist_clipboard( Clipboard_Service $clipboard ) {
		$user_id = function_exists( 'get_current_user_id' ) ? (int) get_current_user_id() : 0;
		if ( $user_id > 0 && function_exists( 'update_user_meta' ) ) {
			update_user_meta( $user_id, self::CLIPBOARD_META, $clipboard->export() );
		}
	}

	/**
	 * @param object $request Request.
	 * @return mixed
	 */
	public static function rename( $request ) {
		return self::respond(
			self::ops()->rename(
				array(
					'attachment_id' => $request->get_param( 'attachment_id' ),
					'filename'      => $request->get_param( 'filename' ),
				)
			)
		);
	}

	/**
	 * @param object $request Request.
	 * @return mixed
	 */
	public static function replace( $request ) {
		$files = $request->get_file_params();
		$file  = isset( $files['file'] ) ? $files['file'] : null;
		if ( ! is_array( $file ) || empty( $file['tmp_name'] ) || ! is_readable( $file['tmp_name'] ) ) {
			return self::respond(
				new \WP_Error( 'wpchill_folders_invalid_replace', 'file upload is required.', array( 'status' => 400 ) )
			);
		}

		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		$contents = file_get_contents( $file['tmp_name'] );
		$mime     = isset( $file['type'] ) ? (string) $file['type'] : '';

		return self::respond(
			self::ops()->replace(
				array(
					'attachment_id' => $request->get_param( 'attachment_id' ),
					'contents'      => (string) $contents,
					'mime'          => $mime,
					'source_name'   => isset( $file['name'] ) ? (string) $file['name'] : '',
				)
			)
		);
	}

	/**
	 * @param object $request Request.
	 * @return mixed
	 */
	public static function duplicate( $request ) {
		return self::respond(
			self::ops()->duplicate(
				array(
					'attachment_id' => $request->get_param( 'attachment_id' ),
					'folder_id'     => $request->get_param( 'folder_id' ),
				)
			)
		);
	}

	/**
	 * @return mixed
	 */
	public static function get_clipboard() {
		return self::respond( self::clipboard()->state() );
	}

	/**
	 * @param object $request Request.
	 * @return mixed
	 */
	public static function set_clipboard( $request ) {
		$action    = sanitize_key( (string) $request->get_param( 'action' ) );
		$clipboard = self::clipboard();
		$ids       = $request->get_param( 'attachment_ids' );
		if ( ! is_array( $ids ) ) {
			$ids = array();
		}

		switch ( $action ) {
			case 'cut':
				$result = $clipboard->cut( array( 'attachment_ids' => $ids ) );
				self::persist_clipboard( $clipboard );
				return self::respond( $result );
			case 'copy':
				$result = $clipboard->copy( array( 'attachment_ids' => $ids ) );
				self::persist_clipboard( $clipboard );
				return self::respond( $result );
			case 'clear':
				$result = $clipboard->clear();
				self::persist_clipboard( $clipboard );
				return self::respond( $result );
			case 'paste':
				$result = $clipboard->paste(
					array(
						'folder_id' => $request->get_param( 'folder_id' ),
					),
					self::ops(),
					self::memberships()
				);
				self::persist_clipboard( $clipboard );
				return self::respond( $result );
			default:
				return self::respond(
					new \WP_Error( 'wpchill_folders_invalid_clipboard', 'Unknown clipboard action.', array( 'status' => 400 ) )
				);
		}
	}

	/**
	 * @param mixed $payload Payload.
	 * @return mixed
	 */
	private static function respond( $payload ) {
		if ( function_exists( 'rest_ensure_response' ) ) {
			return rest_ensure_response( $payload );
		}
		return $payload;
	}
}
