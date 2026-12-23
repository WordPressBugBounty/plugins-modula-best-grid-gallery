<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * "Create bound gallery" in the Media Library, as an upsell (paid-code-to-pro 26).
 *
 * The bound gallery is Pro's. Lite keeps the row action on media folders and
 * remote prefixes and a script that opens the upgrade modal for it, with no
 * create code behind it (maintainer, 2026-12-02: "Rămâne ca upsell"). Where
 * Pro supplies the bound gallery it dequeues this script by its handle and
 * enqueues its own, which answers the same row action.
 */
class Modula_Bound_Gallery_Upsell {

	/** The folders library's row action id. Pro's script answers the same id. */
	const ACTION_ID = 'create-bound-gallery';

	/** The script handle Pro dequeues by name. */
	const HANDLE = 'modula-bound-gallery-media-folder';

	/** The script, relative to the plugin root. */
	const SCRIPT = 'assets/js/admin/bound-gallery-media-folder.js';

	/**
	 * Hook the row action and the script.
	 */
	public function __construct() {
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_on_media_library' ) );
		add_action( 'wp_enqueue_media', array( $this, 'enqueue_with_media_modal' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_modal_style' ), PHP_INT_MAX );

		if ( did_action( 'init' ) ) {
			$this->register_row_action();
			return;
		}
		add_action( 'init', array( $this, 'register_row_action' ) );
	}

	/**
	 * Register "Create bound gallery" on the media folder and remote prefix rows.
	 *
	 * @return bool Whether the library took it on either slot.
	 */
	public function register_row_action() {
		if ( ! function_exists( 'wpchill_folders_register_row_action' ) ) {
			return false;
		}

		$action = array(
			'id'    => self::ACTION_ID,
			'label' => __( 'Create bound gallery', 'modula-best-grid-gallery' ),
		);

		$media  = wpchill_folders_register_row_action( 'media_folder', $action );
		$prefix = wpchill_folders_register_row_action( 'remote_prefix', $action );

		return $media || $prefix;
	}

	/**
	 * `admin_enqueue_scripts`: the Media Library screen.
	 *
	 * @param string $hook Admin page hook.
	 * @return void
	 */
	public function enqueue_on_media_library( $hook ) {
		if ( 'upload.php' !== $hook ) {
			return;
		}
		$this->enqueue();
	}

	/**
	 * `wp_enqueue_media`: the media modal's pickers also show the folders tree.
	 *
	 * @return void
	 */
	public function enqueue_with_media_modal() {
		if ( ! is_admin() ) {
			return;
		}
		$this->enqueue();
	}

	/**
	 * Enqueue the script that opens the upgrade modal. Runs at the default
	 * priority, before Pro's dequeue on the same hooks.
	 *
	 * @return void
	 */
	private function enqueue() {
		// With the media folders off there are no folder rows to answer for.
		if ( ! \Modula\Media_Library\Folders_Setting::enabled() ) {
			return;
		}

		if ( ! current_user_can( 'upload_files' ) || wp_script_is( self::HANDLE, 'enqueued' ) ) {
			return;
		}

		wp_enqueue_script(
			self::HANDLE,
			MODULA_URL . self::SCRIPT,
			array( 'jquery' ),
			MODULA_LITE_VERSION,
			true
		);
		wp_localize_script(
			self::HANDLE,
			'modulaBoundGallery',
			array(
				'actionId' => self::ACTION_ID,
				'ajaxUrl'  => admin_url( 'admin-ajax.php' ),
			)
		);
	}

	/**
	 * The upgrade modal the script opens is styled by the gallery screens'
	 * stylesheet, which the Media Library screen does not load on its own.
	 * Runs last on `admin_enqueue_scripts`, so the style is left out where Pro
	 * has taken the script off. The media modal of other screens gets none:
	 * the stylesheet also restyles that modal's title for the classic editor.
	 *
	 * @param string $hook Admin page hook.
	 * @return void
	 */
	public function enqueue_modal_style( $hook ) {
		if ( 'upload.php' !== $hook || ! wp_script_is( self::HANDLE, 'enqueued' ) ) {
			return;
		}

		Modula_Admin_Assets::enqueue_edit_style();
	}
}
