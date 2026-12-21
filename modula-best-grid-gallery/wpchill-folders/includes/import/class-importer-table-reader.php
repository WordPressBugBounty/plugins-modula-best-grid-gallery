<?php
/**
 * Read rows from named DB-like tables (Folders importers).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Importer_Table_Reader
 */
interface Importer_Table_Reader {

	/**
	 * @param string $table Unprefixed table name (e.g. fbv).
	 * @return bool
	 */
	public function table_exists( $table );

	/**
	 * @param string $table Unprefixed table name.
	 * @return array<int, array<string, mixed>>
	 */
	public function rows( $table );
}
