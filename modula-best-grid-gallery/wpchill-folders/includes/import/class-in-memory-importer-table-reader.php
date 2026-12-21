<?php
/**
 * In-memory table reader for importer tests.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Class In_Memory_Importer_Table_Reader
 */
final class In_Memory_Importer_Table_Reader implements Importer_Table_Reader {

	/**
	 * @var array<string, array<int, array<string, mixed>>>
	 */
	private $tables;

	/**
	 * @param array<string, array<int, array<string, mixed>>> $tables Table map.
	 */
	public function __construct( array $tables ) {
		$this->tables = $tables;
	}

	/**
	 * {@inheritdoc}
	 */
	public function table_exists( $table ) {
		return isset( $this->tables[ (string) $table ] );
	}

	/**
	 * {@inheritdoc}
	 */
	public function rows( $table ) {
		$table = (string) $table;
		return isset( $this->tables[ $table ] ) ? $this->tables[ $table ] : array();
	}
}
