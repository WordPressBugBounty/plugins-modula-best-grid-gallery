<?php
/**
 * Where a folder move keeps what its Undo needs: a short-lived transient
 * behind a random token. The token travels through the browser; the record
 * never does.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Memberships;

use WPChill\Folders\Hosts\Host_Slot_Service;

defined( 'ABSPATH' ) || exit;

/**
 * Class Move_Undo_Store
 */
final class Move_Undo_Store {

	const PREFIX = 'wpchill_folders_move_undo_';

	// An Undo is offered for minutes; an hour bounds a stale toast.
	const TTL = 3600;

	/**
	 * @param array $record What the Undo restores.
	 * @return string|null The token, or null when the record could not be kept (no Undo offered).
	 */
	public function save( array $record ) {
		$token = bin2hex( random_bytes( 16 ) );
		return set_transient( self::PREFIX . $token, $record, self::TTL ) ? $token : null;
	}

	/**
	 * @param string $token Token.
	 * @return array|null The record, or null when it expired or never existed.
	 */
	public function find( $token ) {
		$record = get_transient( self::PREFIX . $token );
		return is_array( $record ) ? $record : null;
	}

	/**
	 * @param string $token Token.
	 * @return void
	 */
	public function forget( $token ) {
		delete_transient( self::PREFIX . $token );
	}

	/**
	 * The host-slot Undo token shape, which a move's token also has: one
	 * pattern, owned by the host slot service.
	 *
	 * @param mixed $token Token from the browser.
	 * @return bool
	 */
	public static function is_token( $token ) {
		return Host_Slot_Service::is_undo_token( $token );
	}
}
