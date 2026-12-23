<?php
/**
 * Thin Modula host bootstrap for wpchill-folders (outside the copy unit).
 *
 * @package Modula
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/media-library/class-folders-setting.php';

/**
 * Host config for the portable media-folder library.
 *
 * Lite does not set storage entitlement; Modula Pro bootstrap does.
 *
 * @return array
 */
function modula_wpchill_folders_host_config() {
	return array(
		// Names the folders the library hides when another media-folder plugin draws its own sidebar.
		'host_name'          => 'Modula',
		'text_domain'        => 'modula-best-grid-gallery',
		'capability'         => 'upload_files',
		// Connections, the storage check, its repairs and notice reach every user's media (offload-audit ticket 32).
		'storage_capability' => 'manage_options',
		'asset_url'          => MODULA_URL . 'wpchill-folders/build/',
		'asset_path'         => MODULA_PATH . 'wpchill-folders/build/',
		'folders_upsell_url' => 'https://wp-modula.com/pricing/?utm_source=modula-lite&utm_medium=folders&utm_campaign=folders-entitlement',
		// Media folders only: the Content page's gallery folders are their own scope and stay on.
		'media_ui'           => \Modula\Media_Library\Folders_Setting::enabled(),
	);
}

/**
 * Load and init the portable media-folder library.
 *
 * @return void
 */
function modula_bootstrap_wpchill_folders() {
	$entry = MODULA_PATH . 'wpchill-folders/wpchill-folders.php';
	if ( ! is_readable( $entry ) ) {
		return;
	}

	require_once $entry;

	if ( ! function_exists( 'wpchill_folders_init' ) ) {
		return;
	}

	if ( function_exists( 'did_action' ) && did_action( 'plugins_loaded' ) ) {
		modula_init_wpchill_folders();
		return;
	}

	if ( function_exists( 'add_action' ) ) {
		add_action( 'plugins_loaded', 'modula_init_wpchill_folders', 10 );
		return;
	}

	modula_init_wpchill_folders();
}

/**
 * Call wpchill_folders_init() with the Lite host config (storage omitted / off).
 *
 * @return void
 */
function modula_init_wpchill_folders() {
	if ( ! function_exists( 'wpchill_folders_init' ) ) {
		return;
	}

	wpchill_folders_init( modula_wpchill_folders_host_config() );
	// The host classes implement library interfaces: without a booted library they cannot load.
	if ( ! modula_wpchill_folders_loaded() ) {
		return;
	}
	modula_register_wpchill_folders_hosts();
}

/**
 * Whether the media-folder library is booted, by Lite or by Pro before it.
 *
 * Not the return value of Lite's wpchill_folders_init(): it is false when Pro
 * booted the library first, and a stand-in without the library (a host that
 * ships none, a test fault) may define the function alone.
 *
 * @return bool
 */
function modula_wpchill_folders_loaded() {
	return class_exists( '\WPChill\Folders\Plugin', false ) && \WPChill\Folders\Plugin::is_loaded();
}

/**
 * Register Modula's host sections and notes in the Media Library (ADR 0060),
 * and the gallery folder scope of the Content page (ADR 0061).
 *
 * They are registered on `init`, after translations load; Pro registers its
 * own later on `init`, so a section it registers with the same id replaces
 * Lite's in place.
 *
 * @return void
 */
function modula_register_wpchill_folders_hosts() {
	require_once MODULA_PATH . 'includes/media-library/class-galleries-section.php';
	require_once MODULA_PATH . 'includes/media-library/class-gallery-write-lock.php';
	require_once MODULA_PATH . 'includes/media-library/class-gallery-changes.php';
	require_once MODULA_PATH . 'includes/media-library/class-albums-section.php';
	require_once MODULA_PATH . 'includes/gallery-folders/class-gallery-object-provider.php';
	require_once MODULA_PATH . 'includes/gallery-folders/class-gallery-scope.php';
	require_once MODULA_PATH . 'includes/gallery-folders/class-gallery-folder-listing.php';
	require_once MODULA_PATH . 'includes/gallery-folders/class-content-galleries-section.php';
	require_once MODULA_PATH . 'includes/gallery-folders/class-gallery-item-move.php';

	// Sidebar order: Galleries, then Albums, in the Media Library and in the
	// gallery scope's own sidebar on the Content page. The scope has no Media
	// Library row.
	$registrations = array(
		array( \Modula\Media_Library\Galleries_Section::class, 'register' ),
		array( \Modula\Media_Library\Albums_Section::class, 'register' ),
		array( \Modula\Gallery_Folders\Gallery_Scope::class, 'register' ),
		array( \Modula\Gallery_Folders\Content_Galleries_Section::class, 'register' ),
		array( \Modula\Media_Library\Albums_Section::class, 'register_in_gallery_folders' ),
	);
	foreach ( $registrations as $register ) {
		if ( did_action( 'init' ) ) {
			call_user_func( $register );
			continue;
		}
		add_action( 'init', $register );
	}
}

modula_bootstrap_wpchill_folders();

// The portable service asks its host about gallery, bound-source and album uses.
add_filter( 'wpchill_folders_cloud_delete_allowed', static function ( $allowed, $id ) {
	return $allowed && \Modula\V2\Abilities\Folders_Dependency::available( 'usage' ) && ! \Modula\V2\Abilities\Attachment_Lifecycle::used( (int) $id );
}, 10, 2 );
