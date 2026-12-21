<?php
/**
 * Custom table installer for wpchill-folders.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders;

defined( 'ABSPATH' ) || exit;

/**
 * Class Schema
 */
final class Schema {

	// 6: folders gain a folder scope (ADR 0061); existing rows default to media.
	const DB_VERSION = 6;

	const OPTION_KEY = 'wpchill_folders_db_version';

	/**
	 * Create/upgrade tables when needed.
	 *
	 * @return void
	 */
	public static function maybe_install() {
		if ( ! function_exists( 'get_option' ) || ! function_exists( 'update_option' ) ) {
			return;
		}

		$installed = (int) get_option( self::OPTION_KEY, 0 );
		if ( $installed >= self::DB_VERSION ) {
			return;
		}

		self::install();
		update_option( self::OPTION_KEY, self::DB_VERSION );
	}

	/**
	 * @return void
	 */
	public static function install() {
		global $wpdb;

		if ( ! isset( $wpdb ) || ! is_object( $wpdb ) ) {
			return;
		}

		if ( ! function_exists( 'dbDelta' ) ) {
			if ( ! defined( 'ABSPATH' ) || ! is_string( ABSPATH ) ) {
				return;
			}
			require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		}

		if ( ! function_exists( 'dbDelta' ) ) {
			return;
		}

		$charset = $wpdb->get_charset_collate();
		$folders     = $wpdb->prefix . 'wpchill_folders';
		$members     = $wpdb->prefix . 'wpchill_folder_memberships';
		$favorites   = $wpdb->prefix . 'wpchill_favorites';
		$usage       = $wpdb->prefix . 'wpchill_attachment_usage';
		$collections = $wpdb->prefix . 'wpchill_collections';
		$labels      = $wpdb->prefix . 'wpchill_collection_labels';

		$sql_folders = "CREATE TABLE {$folders} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			parent_id bigint(20) unsigned DEFAULT NULL,
			name varchar(191) NOT NULL,
			slug varchar(191) NOT NULL,
			menu_order int(11) NOT NULL DEFAULT 0,
			owner_user_id bigint(20) unsigned DEFAULT NULL,
			connection_id varchar(36) DEFAULT NULL,
			remote_prefix varchar(191) DEFAULT NULL,
			color varchar(32) DEFAULT NULL,
			scope varchar(64) NOT NULL DEFAULT 'media',
			created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
			updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
			PRIMARY KEY  (id),
			KEY parent_id (parent_id),
			KEY scope (scope),
			KEY owner_user_id (owner_user_id),
			KEY menu_order (menu_order),
			KEY connection_id (connection_id),
			UNIQUE KEY connection_prefix (connection_id, remote_prefix)
		) {$charset};";

		$sql_members = "CREATE TABLE {$members} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			folder_id bigint(20) unsigned NOT NULL,
			object_id bigint(20) unsigned NOT NULL,
			object_type varchar(32) NOT NULL DEFAULT 'attachment',
			created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
			PRIMARY KEY  (id),
			UNIQUE KEY folder_object (folder_id, object_type, object_id),
			KEY object_lookup (object_type, object_id),
			KEY folder_id (folder_id)
		) {$charset};";

		$sql_favorites = "CREATE TABLE {$favorites} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			object_id bigint(20) unsigned NOT NULL,
			object_type varchar(32) NOT NULL DEFAULT 'attachment',
			created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
			PRIMARY KEY  (id),
			UNIQUE KEY object_lookup (object_type, object_id),
			KEY object_id (object_id)
		) {$charset};";

		$sql_usage = "CREATE TABLE {$usage} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			attachment_id bigint(20) unsigned NOT NULL,
			post_id bigint(20) unsigned NOT NULL,
			context varchar(32) NOT NULL DEFAULT 'content',
			created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
			PRIMARY KEY  (id),
			UNIQUE KEY attachment_post_context (attachment_id, post_id, context),
			KEY post_id (post_id),
			KEY attachment_id (attachment_id)
		) {$charset};";

		// The collections tables stay in the library's schema although Collections are a host's
		// (paid-code-to-pro 27): rows made while the host was active survive a period without it, and
		// the host's code reads and writes these tables without creating them.
		$sql_collections = "CREATE TABLE {$collections} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			name varchar(191) NOT NULL,
			slug varchar(191) NOT NULL,
			color varchar(32) NOT NULL DEFAULT '',
			menu_order int(11) NOT NULL DEFAULT 0,
			created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
			updated_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
			PRIMARY KEY  (id),
			KEY menu_order (menu_order)
		) {$charset};";

		$sql_labels = "CREATE TABLE {$labels} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			collection_id bigint(20) unsigned NOT NULL,
			object_id bigint(20) unsigned NOT NULL,
			object_type varchar(32) NOT NULL DEFAULT 'attachment',
			created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
			PRIMARY KEY  (id),
			UNIQUE KEY collection_object (collection_id, object_type, object_id),
			KEY object_lookup (object_type, object_id)
		) {$charset};";

		dbDelta( $sql_folders );
		dbDelta( $sql_members );
		dbDelta( $sql_favorites );
		dbDelta( $sql_usage );
		dbDelta( $sql_collections );
		dbDelta( $sql_labels );
	}
}
