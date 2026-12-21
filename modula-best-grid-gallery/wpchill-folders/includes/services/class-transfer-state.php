<?php
/**
 * What the free organizer asks about a running folder transfer.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Services;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Transfer_State
 *
 * The `transfer_state` slot (ADR 0062, part 6). Whoever runs folder transfers
 * registers it; with no registration no transfer is running, so no folder is
 * locked and no folder carries an unfinished transfer.
 */
interface Transfer_State {

	/**
	 * @return bool Whether a folder transfer is running.
	 */
	public function has_active();

	/**
	 * @param int $folder_id Media folder id.
	 * @return bool Whether the running transfer locks the folder.
	 */
	public function is_folder_locked( $folder_id );

	/**
	 * @return array<int, array{type:string,transfer_id:string}> Folders whose last transfer did not end
	 *         with every member moved, by folder id.
	 */
	public function incomplete_folders();

	/**
	 * The running transfer's id, so that it alone may change the folders it locks (their new
	 * residence when it ends). Added 2026-12-03 (paid-code-to-pro 29, Q5).
	 *
	 * @return string|null Null when no folder transfer is running.
	 */
	public function active_transfer_id();
}
