<?php
/**
 * One-way Folders importer contract.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Import;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Folders_Importer
 */
interface Folders_Importer {

	/**
	 * @return string Stable id (filebird|happyfiles|rml).
	 */
	public function id();

	/**
	 * @return string Human label.
	 */
	public function label();

	/**
	 * @return bool Whether source data is present (plugin need not be active).
	 */
	public function is_available();

	/**
	 * Preview without writing.
	 *
	 * @return array{
	 *   id:string,
	 *   label:string,
	 *   available:bool,
	 *   folder_count:int,
	 *   membership_count:int,
	 *   folders: array<int, array{source_id:int,name:string,parent_source_id:int|null,member_count:int}>
	 * }
	 */
	public function preview();

	/**
	 * Snapshot for apply: folders + exclusive object→folder map.
	 *
	 * @return array{
	 *   folders: array<int, array{source_id:int,name:string,parent_source_id:int|null}>,
	 *   memberships: array<int, array{object_id:int,source_folder_id:int}>
	 * }
	 */
	public function snapshot();
}
