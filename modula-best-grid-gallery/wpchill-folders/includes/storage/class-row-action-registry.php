<?php
/**
 * Host-registered actions on organizer tree rows.
 *
 * Library does not know host post types. Hosts register id + label.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Row_Action_Registry
 */
final class Row_Action_Registry {

	const SLOT_MEDIA_FOLDER  = 'media_folder';
	const SLOT_REMOTE_PREFIX = 'remote_prefix';

	/**
	 * @var array[]
	 */
	private $actions = array(
		self::SLOT_MEDIA_FOLDER  => array(),
		self::SLOT_REMOTE_PREFIX => array(),
	);

	/**
	 * @param string $slot   media_folder or remote_prefix.
	 * @param array  $action {
	 *     @type string $id    Action id.
	 *     @type string $label Menu label.
	 * }
	 * @return bool True when registered.
	 */
	public function register( $slot, array $action ) {
		$slot = (string) $slot;
		if ( ! isset( $this->actions[ $slot ] ) ) {
			return false;
		}

		$id    = sanitize_key( isset( $action['id'] ) ? (string) $action['id'] : '' );
		$label = isset( $action['label'] ) ? (string) $action['label'] : '';
		if ( '' === $id || '' === $label ) {
			return false;
		}

		$this->actions[ $slot ][] = array(
			'id'    => $id,
			'label' => $label,
		);

		return true;
	}

	/**
	 * @param string $slot media_folder or remote_prefix.
	 * @return array[] Actions with id and label.
	 */
	public function for_slot( $slot ) {
		$slot = (string) $slot;
		if ( ! isset( $this->actions[ $slot ] ) ) {
			return array();
		}

		return $this->actions[ $slot ];
	}
}
