<?php
/**
 * Library bootstrap singleton.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders;

defined( 'ABSPATH' ) || exit;

/**
 * Class Plugin
 */
final class Plugin {

	/**
	 * @var self|null
	 */
	private static $instance = null;

	/**
	 * @var Config
	 */
	private $config;

	/**
	 * @var Storage\Source_Group_Registry
	 */
	private $source_groups;

	/**
	 * @var Storage\Row_Action_Registry
	 */
	private $row_actions;

	/**
	 * @var Hosts\Host_Slot_Registry
	 */
	private $host_slots;

	/**
	 * @var Scopes\Folder_Scope_Registry
	 */
	private $folder_scopes;

	/**
	 * @var Objects\Object_Provider_Registry
	 */
	private $object_providers;

	/**
	 * @var Services\Service_Registry
	 */
	private $services;

	/**
	 * @param Config $config Host config.
	 */
	private function __construct( Config $config ) {
		$this->config           = $config;
		$this->services         = new Services\Service_Registry();
		$this->source_groups    = new Storage\Source_Group_Registry();
		$this->row_actions      = new Storage\Row_Action_Registry();
		$this->host_slots       = new Hosts\Host_Slot_Registry();
		$this->folder_scopes    = new Scopes\Folder_Scope_Registry();
		$this->object_providers = new Objects\Object_Provider_Registry();
	}

	/**
	 * Boot once. Subsequent calls return false.
	 *
	 * @param array $config Host config.
	 * @return bool
	 */
	public static function init( array $config ) {
		if ( null !== self::$instance ) {
			return false;
		}

		self::$instance = new self( Config::from_array( $config ) );
		self::$instance->register_hooks();

		return true;
	}

	/**
	 * @return bool
	 */
	public static function is_loaded() {
		return null !== self::$instance;
	}

	/**
	 * @return self|null
	 */
	public static function instance() {
		return self::$instance;
	}

	/**
	 * @return Config
	 */
	public function config() {
		return $this->config;
	}

	/**
	 * @return Services\Service_Registry
	 */
	public function services() {
		return $this->services;
	}

	/**
	 * The service a host registered in a slot, read where free code needs it.
	 *
	 * @param string $slot Slot name (Services\Service_Registry::SLOTS).
	 * @return object|null Null before the library boots and while the slot is empty.
	 */
	public static function service( $slot ) {
		return null === self::$instance ? null : self::$instance->services->get( $slot );
	}

	/**
	 * Whether a host supplies storage (paid-code-to-pro 29): only storage fills the `entry_policy` slot,
	 * since filing into a storage folder offloads the file. The storage config flag is not this answer:
	 * a host's older release passes it to a library that no longer carries storage.
	 *
	 * @return bool
	 */
	public static function storage_supplied() {
		return null !== self::service( 'entry_policy' );
	}

	/**
	 * @return Storage\Source_Group_Registry
	 */
	public function source_groups() {
		return $this->source_groups;
	}

	/**
	 * @return Storage\Row_Action_Registry
	 */
	public function row_actions() {
		return $this->row_actions;
	}

	/**
	 * @return Hosts\Host_Slot_Registry
	 */
	public function host_slots() {
		return $this->host_slots;
	}

	/**
	 * @return Scopes\Folder_Scope_Registry
	 */
	public function folder_scopes() {
		return $this->folder_scopes;
	}

	/**
	 * @return Objects\Object_Provider_Registry
	 */
	public function object_providers() {
		return $this->object_providers;
	}

	/**
	 * @return void
	 */
	private function register_hooks() {
		if ( ! function_exists( 'add_action' ) ) {
			return;
		}

		add_action( 'init', array( Schema::class, 'maybe_install' ), 5 );
		Usage\Usage_Service::register_hooks();
		add_action( 'rest_api_init', array( Rest\Status_Controller::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( Rest\Folders_Controller::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( Rest\Memberships_Controller::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( Rest\Favorites_Controller::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( Rest\Objects_Controller::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( Rest\Usage_Controller::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( Rest\File_Ops_Controller::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( Rest\Import_Controller::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( Rest\Host_Slots_Controller::class, 'register_routes' ) );
		add_action( 'rest_api_init', array( Rest\Folder_Parity_Controller::class, 'register_routes' ) );
		// Storage, collections and discovery are a host's (paid-code-to-pro 27, 29): it registers them
		// through the seams of ADR 0062 part 6; the free organizer reads only the seams.
		$this->register_kept_storage();
		Admin\Media_Library::register_query_hooks();
		Admin\Upload_Into_Folder::register_hooks();
		if ( $this->config->media_ui() ) {
			$this->register_media_ui();
		}
	}

	/**
	 * Everything the media scope draws in wp-admin.
	 *
	 * @return void
	 */
	private function register_media_ui() {
		Admin\Folders_Workspace::register_hooks();
		Admin\Media_Library::register_ui_hooks();
		Admin\Other_Folder_Sidebar_Notice::register_hooks();
		Admin\Attachment_Location::register_hooks();
	}

	/**
	 * The storage code Lite keeps without Pro (paid-code-to-pro 28, ticket 16): it runs with no entitlement
	 * and no registration, sends no request, and reads only the kept records (Storage\Storage_Records).
	 *
	 * @return void
	 */
	private function register_kept_storage() {
		$maps = Storage\Storage_Records::provider_maps();
		// Files offloaded while the entitlement was on keep their URLs after it is gone.
		Storage\Attachment_Url_Rewriter::register( $maps, Storage\Storage_Records::connection_locations() );
		Storage\Content_Url_Rewriter::register();
		Storage\Previous_Locations::register();
		Storage\Offloaded_Image_Guard::register( $maps );
		// A deleted attachment's objects are recorded; the `remote_deletion` slot, if filled, deletes them.
		Storage\Attachment_Deletion::register( $maps );
		// A name an offloaded attachment still has is not given to a new upload.
		Storage\Attachment_Name_Reservation::register();
		// Moving off the index option: on admin visits, and with the storage check's daily run for sites
		// run only by WP-CLI or REST.
		$migrate_index = static function () {
			Storage\Storage_Records::provider_maps()->migrate_legacy_index();
		};
		add_action( 'admin_init', $migrate_index );
		add_action( Storage\Storage_Records::AUTOMATIC_SCAN_HOOK, $migrate_index, 5 );
	}
}
