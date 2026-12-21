<?php
/**
 * Admin notice: another media-folder plugin's sidebar is shown, ours is hidden.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Admin;

use WPChill\Folders\Plugin;
use WPChill\Folders\Rest\Import_Controller;

defined( 'ABSPATH' ) || exit;

/**
 * Class Other_Folder_Sidebar_Notice
 *
 * Shown on the Media Library only, to users who may import folders, until
 * each dismisses it.
 */
final class Other_Folder_Sidebar_Notice {

	const DISMISS_ACTION = 'wpchill_folders_dismiss_other_sidebar';

	const USER_META_DISMISSED = 'wpchill_folders_other_sidebar_notice_dismissed';

	/**
	 * @return void
	 */
	public static function register_hooks() {
		if ( ! function_exists( 'add_action' ) ) {
			return;
		}
		add_action( 'admin_notices', array( __CLASS__, 'render' ) );
		add_action( 'admin_post_' . self::DISMISS_ACTION, array( __CLASS__, 'dismiss' ) );
	}

	/**
	 * @return void
	 */
	public static function render() {
		if ( ! self::is_media_library() || ! Import_Controller::can_manage() || self::dismissed( get_current_user_id() ) ) {
			return;
		}
		$state = Other_Folder_Sidebars::sidebar_state();
		if ( $state['mount'] ) {
			return;
		}

		$dismiss = wp_nonce_url( admin_url( 'admin-post.php?action=' . self::DISMISS_ACTION ), self::DISMISS_ACTION );

		printf(
			'<div class="notice notice-info"><p>%1$s <a href="%2$s">%3$s</a> | <a href="%4$s">%5$s</a></p></div>',
			esc_html( self::message( $state['otherPlugin']['label'] ) ),
			// The Folders importer sits in the Folders workspace's sidebar.
			esc_url( admin_url( 'upload.php?page=' . Folders_Workspace::MENU_SLUG ) ),
			esc_html__( 'Import its folders', 'modula-best-grid-gallery' ),
			esc_url( $dismiss ),
			esc_html__( 'Dismiss', 'modula-best-grid-gallery' )
		);
	}

	/**
	 * @param string $plugin Label of the active plugin.
	 * @return string
	 */
	private static function message( $plugin ) {
		$host = Plugin::is_loaded() ? Plugin::instance()->config()->host_name() : '';
		if ( '' === $host ) {
			return sprintf(
				/* translators: %s: name of another media folder plugin */
				__( '%s already adds folders to the Media Library, so these media folders are hidden here to avoid two folder sidebars.', 'modula-best-grid-gallery' ),
				$plugin
			);
		}
		return sprintf(
			/* translators: 1: name of another media folder plugin, 2: name of the plugin whose folders are hidden */
			__( '%1$s already adds folders to the Media Library, so the %2$s media folders are hidden here to avoid two folder sidebars.', 'modula-best-grid-gallery' ),
			$plugin,
			$host
		);
	}

	/**
	 * admin-post handler: hide the notice for this user.
	 *
	 * @return void
	 */
	public static function dismiss() {
		check_admin_referer( self::DISMISS_ACTION );
		if ( ! Import_Controller::can_manage() ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to do that.', 'modula-best-grid-gallery' ), 403 );
		}
		update_user_meta( get_current_user_id(), self::USER_META_DISMISSED, 1 );

		$back = wp_get_referer();
		wp_safe_redirect( $back ? $back : admin_url( 'upload.php' ) );
		exit;
	}

	/**
	 * @param int $user_id User id.
	 * @return bool
	 */
	public static function dismissed( $user_id ) {
		return '' !== (string) get_user_meta( (int) $user_id, self::USER_META_DISMISSED, true );
	}

	/**
	 * The Media Library itself, not the Folders workspace or settings pages under it.
	 *
	 * @return bool
	 */
	private static function is_media_library() {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		return is_object( $screen ) && isset( $screen->id ) && 'upload' === $screen->id;
	}
}
