<?php
/**
 * The services the free organizer calls and a host provides.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Services;

use WPChill\Folders\Memberships\Folder_Entry_Policy;

defined( 'ABSPATH' ) || exit;

/**
 * Class Service_Registry
 *
 * A closed table of slots (ADR 0062, part 6). An unknown slot, a value that is
 * not the slot's type, or a second registration of a slot is refused; the
 * first registration wins. Free code reads a slot where it needs the service,
 * so a registration made after the library booted is seen.
 */
final class Service_Registry {

	/**
	 * Slot => the interface its service implements.
	 */
	const SLOTS = array(
		'transfer_state'  => Transfer_State::class,
		'remote_deletion' => Remote_Deletion::class,
		'entry_policy'    => Folder_Entry_Policy::class,
	);

	/**
	 * @var array<string, object>
	 */
	private $services = array();

	/**
	 * @param string $slot    Slot name.
	 * @param mixed  $service Service implementing the slot's interface.
	 * @return bool True when registered.
	 */
	public function register( $slot, $service ) {
		$slot = (string) $slot;
		if ( ! isset( self::SLOTS[ $slot ] ) || isset( $this->services[ $slot ] ) ) {
			return false;
		}
		if ( ! is_object( $service ) || ! is_a( $service, self::SLOTS[ $slot ] ) ) {
			return false;
		}
		$this->services[ $slot ] = $service;
		return true;
	}

	/**
	 * @param string $slot Slot name.
	 * @return object|null The registered service; null when the slot is empty or unknown.
	 */
	public function get( $slot ) {
		return $this->services[ (string) $slot ] ?? null;
	}
}
