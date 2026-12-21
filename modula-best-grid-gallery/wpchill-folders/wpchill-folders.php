<?php
/**
 * WPChill Folders — portable media-folder library entry.
 *
 * Hard-isolated copy unit. Hosts call wpchill_folders_init() only.
 *
 * @package WPChill_Folders
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'wpchill_folders_init' ) ) {

	define( 'WPCHILL_FOLDERS_VERSION', '0.1.0' );
	define( 'WPCHILL_FOLDERS_PATH', __DIR__ . '/' );
	define( 'WPCHILL_FOLDERS_REST_NAMESPACE', 'wpchill-folders/v1' );

	require_once WPCHILL_FOLDERS_PATH . 'includes/class-config.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/class-plugin.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/class-schema.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/memberships/class-folder-entry-policy.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/services/class-transfer-state.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/services/class-remote-deletion.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/services/class-service-registry.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/scopes/class-folder-scope.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/scopes/class-folder-scope-registry.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/folders/class-folder-color.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/folders/class-folder-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/folders/class-in-memory-folder-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/folders/class-wpdb-folder-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/folders/class-folder-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/folders/class-folder-delete-undo.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/memberships/class-membership-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/memberships/class-in-memory-membership-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/memberships/class-wpdb-membership-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/memberships/class-move-undo-store.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/memberships/class-folder-move-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/memberships/class-membership-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/favorites/class-favorite-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/favorites/class-in-memory-favorite-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/favorites/class-wpdb-favorite-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/favorites/class-favorite-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/usage/class-usage-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/usage/class-in-memory-usage-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/usage/class-wpdb-usage-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/usage/class-usage-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/attachments/class-attachment-gateway.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/attachments/class-in-memory-attachment-gateway.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/attachments/class-wp-attachment-gateway.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/class-mutation-lock.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/attachments/class-file-ops-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/attachments/class-clipboard-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-desktop-tree-planner.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-desktop-import-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-importer-table-reader.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-in-memory-importer-table-reader.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-wpdb-importer-table-reader.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-importer-term-reader.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-in-memory-importer-term-reader.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-wp-importer-term-reader.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-folders-importer.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-filebird-folders-importer.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-happyfiles-folders-importer.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-rml-folders-importer.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/import/class-folders-import-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/objects/class-foldable-object-provider.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/objects/class-in-memory-foldable-object-provider.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/objects/class-wp-attachment-object-provider.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/objects/class-upload-date-order.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/objects/class-object-provider-registry.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-source-group-list-adapter.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-paged-source-group-list-adapter.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-source-group-registry.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-in-memory-source-group-list-adapter.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-row-action-registry.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/hosts/class-host-slot-registry.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/hosts/class-host-slot-service.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-connection-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-option-connection-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-connection-locations.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-object-url.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-file-family.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-provider-map.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-provider-map-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-option-provider-map-repository.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-storage-records.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-source-group-summaries.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-previous-locations.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-offload-progress.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-offloaded-image-guard.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-attachment-objects.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-pending-remote-deletion.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-local-file-owners.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-attachment-name-reservation.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-attachment-deletion.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-attachment-url-rewriter.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/storage/class-content-url-rewriter.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-status-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-folder-scopes.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-folders-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-memberships-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-favorites-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-usage-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-file-ops-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-import-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-folder-parity-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-objects-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/rest/class-host-slots-controller.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/admin/class-attachment-query-filter.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/admin/class-media-library.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/admin/class-other-folder-sidebars.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/admin/class-other-folder-sidebar-notice.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/admin/class-upload-into-folder.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/admin/class-attachment-location.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/admin/class-script-translations.php';
	require_once WPCHILL_FOLDERS_PATH . 'includes/admin/class-folders-workspace.php';

	/**
	 * Bootstrap the library. First successful call wins (singleton).
	 *
	 * @param array $config {
	 *     Host configuration.
	 *
	 *     @type string $text_domain Text domain for translations.
	 *     @type string $capability  Capability required for REST (default upload_files).
	 *     @type string $storage_capability Capability for site-wide storage work, asked on top of
	 *                                      $capability: connections, the storage check, its repairs
	 *                                      and notice, the Folders Storage page (default manage_options).
	 *     @type string $asset_url   Base URL for built assets (optional until UI tickets).
	 *     @type string $asset_path  Base filesystem path for assets (optional).
	 *     @type bool   $storage     Storage entitlement (default false).
	 *     @type bool   $folders     Folders entitlement (default false). It no longer switches collections or
	 *                               discovery on: a host registers those (paid-code-to-pro 27).
	 *     @type string $folders_upsell_url Optional URL shown when Folders entitlement is off.
	 *     @type string $host_name   Optional product name for the library's messages, such as the
	 *                               notice shown when another media-folder plugin's sidebar is used.
	 * }
	 * @return bool True if this call booted the library; false if already loaded.
	 */
	function wpchill_folders_init( array $config = array() ) {
		return \WPChill\Folders\Plugin::init( $config );
	}

	/**
	 * Register a service the free organizer calls (ADR 0062, part 6), in one of a closed table of slots:
	 *
	 * - `transfer_state` (\WPChill\Folders\Services\Transfer_State): whether a folder transfer runs and
	 *   which folders it locks. Without one, no transfer is running.
	 * - `remote_deletion` (\WPChill\Folders\Services\Remote_Deletion): finishes the deletion of an
	 *   offloaded attachment's objects. Without one, the record waits and nothing is sent.
	 * - `entry_policy` (\WPChill\Folders\Memberships\Folder_Entry_Policy): what filing a media file into
	 *   a folder also does. Without one, the file is only filed.
	 *
	 * Register after wpchill_folders_init() and before `init`. Guard the call with function_exists():
	 * another host's older copy of the library may be the one loaded.
	 *
	 * @param string $slot    Slot name.
	 * @param object $service Service implementing the slot's interface.
	 * @return bool False before the library boots, for an unknown slot, a value of the wrong type, or a
	 *              slot already filled (the first registration wins).
	 */
	function wpchill_folders_register_service( $slot, $service ) {
		if ( ! \WPChill\Folders\Plugin::is_loaded() ) {
			return false;
		}

		return \WPChill\Folders\Plugin::instance()->services()->register( $slot, $service );
	}

	/**
	 * Register a source group: a sidebar row whose children a list adapter supplies. The first group
	 * registered with an id wins.
	 *
	 * @param string                                            $id      Source group id.
	 * @param string                                            $label   Sidebar label.
	 * @param \WPChill\Folders\Storage\Source_Group_List_Adapter $adapter List adapter.
	 * @return bool
	 */
	function wpchill_folders_register_source_group( $id, $label, \WPChill\Folders\Storage\Source_Group_List_Adapter $adapter ) {
		if ( ! \WPChill\Folders\Plugin::is_loaded() ) {
			return false;
		}

		return \WPChill\Folders\Plugin::instance()->source_groups()->register( $id, $label, $adapter );
	}

	/**
	 * Register a host action on a tree-row slot (media_folder or remote_prefix).
	 *
	 * @param string $slot   Slot name.
	 * @param array  $action Action with id and label.
	 * @return bool
	 */
	function wpchill_folders_register_row_action( $slot, array $action ) {
		if ( ! \WPChill\Folders\Plugin::is_loaded() ) {
			return false;
		}

		return \WPChill\Folders\Plugin::instance()->row_actions()->register( $slot, $action );
	}

	/**
	 * Register a host section in the Media Library sidebar, or replace the
	 * one registered with the same id (a paid add-on replacing a locked one).
	 * The media modal and the Folders workspace never show it. With `scope`
	 * set to a host's folder scope, it is that scope's section instead (the
	 * organizer sidebar the host mounts) and never the Media Library's.
	 *
	 * @see \WPChill\Folders\Hosts\Host_Slot_Registry::register_section() for the definition and callback shapes.
	 *
	 * @param array $section Section definition.
	 * @return bool
	 */
	function wpchill_folders_register_host_section( array $section ) {
		if ( ! \WPChill\Folders\Plugin::is_loaded() ) {
			return false;
		}

		return \WPChill\Folders\Plugin::instance()->host_slots()->register_section( $section );
	}

	/**
	 * Register a host note: a line under each thumbnail (`thumbnail`) or in
	 * the header above the grid for a media folder (`header`).
	 *
	 * @see \WPChill\Folders\Hosts\Host_Slot_Registry::register_note() for the callback shapes.
	 *
	 * @param array $note Note with id, slot and callback.
	 * @return bool
	 */
	function wpchill_folders_register_host_note( array $note ) {
		if ( ! \WPChill\Folders\Plugin::is_loaded() ) {
			return false;
		}

		return \WPChill\Folders\Plugin::instance()->host_slots()->register_note( $note );
	}

	/**
	 * Register a folder scope (ADR 0061): a separate, local-only tree of folders
	 * for the host's object types, or replace the one registered with the same id.
	 * Every folder, membership and count request then accepts `scope`.
	 *
	 * @see \WPChill\Folders\Scopes\Folder_Scope_Registry::register() for the definition and callback shapes.
	 *
	 * @param array $scope Scope definition.
	 * @return bool
	 */
	function wpchill_folders_register_scope( array $scope ) {
		if ( ! \WPChill\Folders\Plugin::is_loaded() ) {
			return false;
		}

		return \WPChill\Folders\Plugin::instance()->folder_scopes()->register( $scope );
	}

	/**
	 * Register the object provider for a host object type: the objects that
	 * still exist (not trashed), which the scope's counts and moves go through.
	 *
	 * @param string                                            $object_type Object type its scope holds.
	 * @param \WPChill\Folders\Objects\Foldable_Object_Provider $provider    Provider.
	 * @return bool
	 */
	function wpchill_folders_register_object_provider( $object_type, \WPChill\Folders\Objects\Foldable_Object_Provider $provider ) {
		if ( ! \WPChill\Folders\Plugin::is_loaded() ) {
			return false;
		}

		return \WPChill\Folders\Plugin::instance()->object_providers()->register( $object_type, $provider );
	}

	/**
	 * A registered folder scope.
	 *
	 * @param string $scope_id Scope id.
	 * @return \WPChill\Folders\Scopes\Folder_Scope|null Null when no such scope is registered.
	 */
	function wpchill_folders_scope( $scope_id ) {
		return \WPChill\Folders\Rest\Folder_Scopes::registry()->get( (string) $scope_id );
	}

	/**
	 * The membership service of a host's folder scope: the one the library's
	 * REST uses, counting and checking through the scope's object providers.
	 *
	 * @param string $scope_id Scope id.
	 * @return \WPChill\Folders\Memberships\Membership_Service|null Null when no such scope is registered.
	 */
	function wpchill_folders_scoped_memberships( $scope_id ) {
		$scope = wpchill_folders_scope( $scope_id );
		if ( null === $scope ) {
			return null;
		}
		return \WPChill\Folders\Rest\Memberships_Controller::service()->for_scope( $scope, \WPChill\Folders\Rest\Folder_Scopes::providers() );
	}

	/**
	 * The folder service of a host's folder scope's tree: the one the
	 * library's REST uses.
	 *
	 * @param string $scope_id Scope id.
	 * @return \WPChill\Folders\Folders\Folder_Service|null Null when no such scope is registered.
	 */
	function wpchill_folders_scoped_folders( $scope_id ) {
		$scope = wpchill_folders_scope( $scope_id );
		return null === $scope ? null : \WPChill\Folders\Rest\Folders_Controller::service()->for_scope( $scope );
	}

	/**
	 * The host sections registered for a folder scope, as the client reads
	 * them (no callbacks): the organizer's `hostSections`.
	 *
	 * @param string $scope_id Scope id.
	 * @return array[] Empty before the library boots.
	 */
	function wpchill_folders_host_section_definitions( $scope_id ) {
		if ( ! \WPChill\Folders\Plugin::is_loaded() ) {
			return array();
		}
		return \WPChill\Folders\Plugin::instance()->host_slots()->definitions( (string) $scope_id );
	}

	/**
	 * The view that names a host section's row (`host:{section}:{row}`), as
	 * the sidebars report a chosen row.
	 *
	 * @param string $section_id Section id.
	 * @param string $row_id     Row id.
	 * @return string
	 */
	function wpchill_folders_host_view( $section_id, $row_id ) {
		return \WPChill\Folders\Hosts\Host_Slot_Service::view( $section_id, $row_id );
	}

	/**
	 * The host section row a view names.
	 *
	 * @param mixed $view Any view.
	 * @return array{section: string, row: string}|null Null for any other view.
	 */
	function wpchill_folders_parse_host_view( $view ) {
		return \WPChill\Folders\Hosts\Host_Slot_Service::parse_view( $view );
	}

	/**
	 * Whether an attachment's file lives on storage: the library maps it to an
	 * object in a bucket, so its URLs are the bucket's and its local file may
	 * not exist. Hosts ask this instead of reading the library's post meta.
	 *
	 * Answers from the map alone, without a request to the bucket, so it is
	 * true for a map whose connection was since deleted (such an attachment
	 * has no URL at all).
	 *
	 * @param int $attachment_id Attachment id.
	 * @return bool
	 */
	function wpchill_folders_attachment_on_storage( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		if ( $attachment_id <= 0 ) {
			return false;
		}
		return null !== \WPChill\Folders\Storage\Storage_Records::provider_maps()->find_by_attachment( $attachment_id );
	}
}
