<?php
/**
 * Host configuration for wpchill-folders.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders;

defined( 'ABSPATH' ) || exit;

/**
 * Class Config
 */
final class Config {

	/**
	 * Storage capability when the host names none: site-wide storage work reaches every user's
	 * media, so administrators only.
	 */
	const DEFAULT_STORAGE_CAPABILITY = 'manage_options';

	/**
	 * @var string
	 */
	private $text_domain;

	/**
	 * @var string
	 */
	private $capability;

	/**
	 * @var string
	 */
	private $storage_capability;

	/**
	 * @var string
	 */
	private $asset_url;

	/**
	 * @var string
	 */
	private $asset_path;

	/**
	 * @var bool
	 */
	private $storage;

	/**
	 * @var bool
	 */
	private $folders;

	/**
	 * @var string
	 */
	private $folders_upsell_url;

	/**
	 * @var string
	 */
	private $host_name;

	/**
	 * @var bool
	 */
	private $media_ui;

	/**
	 * @param array $config Raw host config.
	 */
	private function __construct( array $config ) {
		$this->text_domain        = isset( $config['text_domain'] ) ? (string) $config['text_domain'] : 'wpchill-folders';
		$this->capability         = isset( $config['capability'] ) ? (string) $config['capability'] : 'upload_files';
		$this->storage_capability = isset( $config['storage_capability'] ) ? (string) $config['storage_capability'] : self::DEFAULT_STORAGE_CAPABILITY;
		$this->asset_url          = isset( $config['asset_url'] ) ? (string) $config['asset_url'] : '';
		$this->asset_path         = isset( $config['asset_path'] ) ? (string) $config['asset_path'] : '';
		// `object_types` is no longer read: folder scopes say which types each tree holds (ADR 0061).
		$this->storage            = ! empty( $config['storage'] );
		$this->folders            = ! empty( $config['folders'] );
		$upsell_url               = isset( $config['folders_upsell_url'] ) ? trim( (string) $config['folders_upsell_url'] ) : '';
		$this->folders_upsell_url = function_exists( 'esc_url_raw' ) ? (string) esc_url_raw( $upsell_url ) : $upsell_url;
		$this->host_name          = isset( $config['host_name'] ) ? trim( (string) $config['host_name'] ) : '';
		$this->media_ui           = ! isset( $config['media_ui'] ) || (bool) $config['media_ui'];
	}

	/**
	 * @param array $config Raw host config.
	 * @return self
	 */
	public static function from_array( array $config ) {
		return new self( $config );
	}

	/**
	 * @return string
	 */
	public function text_domain() {
		return $this->text_domain;
	}

	/**
	 * @return string
	 */
	public function capability() {
		return $this->capability;
	}

	/**
	 * Capability for site-wide storage work: connections and their failures, the storage check,
	 * its repairs and notice, and the Folders Storage page. Asked on top of capability().
	 *
	 * @return string
	 */
	public function storage_capability() {
		return $this->storage_capability;
	}

	/**
	 * @return string
	 */
	public function asset_url() {
		return $this->asset_url;
	}

	/**
	 * @return string
	 */
	public function asset_path() {
		return $this->asset_path;
	}

	/**
	 * Host storage entitlement. False: no extra source groups, storage settings, or transfer routes.
	 *
	 * @return bool
	 */
	public function storage() {
		return $this->storage;
	}

	/**
	 * Host Folders entitlement. Collections and discovery are a host's own registrations
	 * (paid-code-to-pro 27); the flag goes with ticket 42.
	 *
	 * @return bool
	 */
	public function folders() {
		return $this->folders;
	}

	/**
	 * Optional host URL for the locked Folders entitlement upsell.
	 *
	 * @return string
	 */
	public function folders_upsell_url() {
		return $this->folders_upsell_url;
	}

	/**
	 * The host's product name for the library's own messages, or '' to name none.
	 *
	 * @return string
	 */
	public function host_name() {
		return $this->host_name;
	}

	/**
	 * Whether the media scope draws in wp-admin: the Media Library, the media modals, attachment
	 * details and the Folders workspace. On unless the host turns it off. Host scopes (ADR 0061),
	 * the REST routes and the kept storage do not depend on it.
	 *
	 * @return bool
	 */
	public function media_ui() {
		return $this->media_ui;
	}

	/**
	 * Fixed REST namespace (not host-prefixed).
	 *
	 * @return string
	 */
	public function rest_namespace() {
		return WPCHILL_FOLDERS_REST_NAMESPACE;
	}
}
