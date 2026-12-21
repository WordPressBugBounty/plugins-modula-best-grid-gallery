<?php
/**
 * Assign newly uploaded attachments into the selected media folder.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Admin;

use WPChill\Folders\Memberships\Membership_Service;
use WPChill\Folders\Rest\Memberships_Controller;

defined( 'ABSPATH' ) || exit;

/**
 * Class Upload_Into_Folder
 */
final class Upload_Into_Folder {

	/**
	 * @return void
	 */
	public static function register_hooks() {
		if ( function_exists( 'add_action' ) ) {
			add_action( 'add_attachment', array( __CLASS__, 'on_add_attachment' ) );
		}
	}

	/**
	 * @param int $attachment_id New attachment id.
	 * @return void
	 */
	public static function on_add_attachment( $attachment_id ) {
		$raw = '';
		if ( isset( $_POST['wpchill_folder'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Missing
			$raw = function_exists( 'wp_unslash' ) ? wp_unslash( $_POST['wpchill_folder'] ) : $_POST['wpchill_folder']; // phpcs:ignore WordPress.Security.NonceVerification.Missing,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			if ( function_exists( 'sanitize_text_field' ) ) {
				$raw = sanitize_text_field( $raw );
			}
		}

		self::assign_uploaded_attachment( (int) $attachment_id, $raw, Memberships_Controller::service() );
	}

	/**
	 * @param mixed $raw Raw wpchill_folder from upload request.
	 * @return int Positive media folder id, or 0 when not assignable.
	 */
	public static function folder_id_from_raw( $raw ) {
		if ( is_int( $raw ) ) {
			return $raw > 0 ? $raw : 0;
		}

		if ( is_string( $raw ) ) {
			$trimmed = strtolower( trim( $raw ) );
			if ( 'all' === $trimmed || 'uncategorized' === $trimmed || '' === $trimmed ) {
				return 0;
			}
			if ( ctype_digit( $trimmed ) ) {
				$id = (int) $trimmed;
				return $id > 0 ? $id : 0;
			}
		}

		return 0;
	}

	/**
	 * @param int                $attachment_id New attachment id.
	 * @param mixed              $raw_folder    Raw folder view from the upload request.
	 * @param Membership_Service $service       Membership façade.
	 * @return array|null Assigned membership row, or null when skipped or failed.
	 */
	public static function assign_uploaded_attachment( $attachment_id, $raw_folder, Membership_Service $service ) {
		$attachment_id = (int) $attachment_id;
		if ( $attachment_id <= 0 ) {
			return null;
		}

		$folder_id = self::folder_id_from_raw( $raw_folder );
		if ( $folder_id <= 0 ) {
			return null;
		}

		$result = $service->assign(
			array(
				'folder_id'   => $folder_id,
				'object_id'   => $attachment_id,
				'object_type' => 'attachment',
			)
		);

		if ( self::is_error( $result ) ) {
			return null;
		}

		return $result;
	}

	/**
	 * @param mixed $result Service result.
	 * @return bool
	 */
	private static function is_error( $result ) {
		if ( function_exists( 'is_wp_error' ) && \is_wp_error( $result ) ) {
			return true;
		}
		return is_array( $result ) && isset( $result['code'], $result['message'] );
	}
}
