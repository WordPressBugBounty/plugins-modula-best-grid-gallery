<?php
/**
 * $wpdb-backed table reader for Folders importers.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Class Wpdb_Importer_Table_Reader
 */
final class Wpdb_Importer_Table_Reader implements Importer_Table_Reader {

	/**
	 * {@inheritdoc}
	 */
	public function table_exists( $table ) {
		global $wpdb;
		if ( ! isset( $wpdb ) || ! is_object( $wpdb ) ) {
			return false;
		}

		$name = $wpdb->prefix . preg_replace( '/[^a-z0-9_]/i', '', (string) $table );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$found = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $name ) );
		return $found === $name;
	}

	/**
	 * {@inheritdoc}
	 */
	public function rows( $table ) {
		global $wpdb;
		if ( ! $this->table_exists( $table ) ) {
			return array();
		}

		$name = $wpdb->prefix . preg_replace( '/[^a-z0-9_]/i', '', (string) $table );
		// Table name is sanitized above; cannot use prepare placeholders for identifiers.
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$results = $wpdb->get_results( "SELECT * FROM `{$name}`", ARRAY_A );
		return is_array( $results ) ? $results : array();
	}
}
