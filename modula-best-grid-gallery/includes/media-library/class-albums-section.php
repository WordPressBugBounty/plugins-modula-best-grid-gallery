<?php
/**
 * Albums host section in the Media Library and in the Content page's gallery
 * folders sidebar, locked in Lite.
 *
 * Modula's side of the wpchill-folders host slots (ADR 0060). Albums are a
 * Pro feature: Lite registers the section locked, and Modula Pro registers
 * the same id again with its callbacks, which replaces this one in place.
 *
 * @package Modula
 */

namespace Modula\Media_Library;

use Modula\Gallery_Folders\Gallery_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * The locked Albums section: heading, PRO pill, what Pro adds and the Albums
 * upsell.
 */
final class Albums_Section {

	/** Host section id; Pro registers the working section under the same id. */
	const ID = 'albums';

	/** Where the locked section leads: the Albums upsell's pricing page. */
	const UPSELL_URL = 'https://wp-modula.com/pricing/?utm_source=upsell&utm_medium=media-library&utm_campaign=modula-albums';

	/** Where the locked section of the Content page's sidebar leads: the same page, from the Content page. */
	const CONTENT_PAGE_UPSELL_URL = 'https://wp-modula.com/pricing/?utm_source=upsell&utm_medium=content-page&utm_campaign=modula-albums';

	/**
	 * Register the locked section with wpchill-folders.
	 *
	 * Runs on `init` (the label is translated), before Pro's registration.
	 *
	 * @return void
	 */
	public static function register() {
		if ( ! function_exists( 'wpchill_folders_register_host_section' ) ) {
			return;
		}

		wpchill_folders_register_host_section(
			array(
				'id'          => self::ID,
				'label'       => __( 'Albums', 'modula-best-grid-gallery' ),
				'tag'         => 'Modula',
				'locked'      => true,
				'description' => self::description(),
				'upsell_url'  => self::UPSELL_URL,
			)
		);
	}

	/**
	 * The locked section's line under its heading (paid-code-to-pro 41).
	 *
	 * @return string What Pro adds.
	 */
	private static function description() {
		return __( 'Pro adds albums: group your galleries into albums and show them together on one page.', 'modula-best-grid-gallery' );
	}

	/**
	 * Register the locked section in the Content page's sidebar: the gallery
	 * folder scope's Albums (content-folders ticket 07). Pro registers the
	 * same id in that scope with its album rows, which replaces this one.
	 *
	 * Runs on `init`, before Pro's registration.
	 *
	 * @return void
	 */
	public static function register_in_gallery_folders() {
		if ( ! function_exists( 'wpchill_folders_register_host_section' ) ) {
			return;
		}

		wpchill_folders_register_host_section(
			array(
				'scope'       => Gallery_Scope::ID,
				'id'          => self::ID,
				'label'       => __( 'Albums', 'modula-best-grid-gallery' ),
				'locked'      => true,
				'description' => self::description(),
				'upsell_url'  => self::CONTENT_PAGE_UPSELL_URL,
			)
		);
	}
}
