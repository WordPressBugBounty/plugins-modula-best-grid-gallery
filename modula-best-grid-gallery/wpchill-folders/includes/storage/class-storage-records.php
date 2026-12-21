<?php
/**
 * The storage records Lite reads without Pro: the provider maps and the connections' locations.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Storage_Records
 *
 * One instance of each per request, shared by the kept set's hooks, the free
 * code that asks whether a file is on storage, and the storage feature
 * (Source_Groups_Controller::provider_maps() returns the same maps). It lives
 * in kept code, so nothing Lite keeps reaches a controller that moves to Pro
 * (paid-code-to-pro 28, ticket 16 cut 8).
 */
final class Storage_Records {

	/**
	 * The storage check's daily action (Consistency_Scan_Service::HOOK_AUTOMATIC). Its name is kept here
	 * because the kept set listens to it too: the provider map index migrates there on sites run only by
	 * WP-CLI or REST.
	 */
	const AUTOMATIC_SCAN_HOOK = 'wpchill_folders_automatic_storage_scan';

	/**
	 * @var Provider_Map_Repository|null
	 */
	private static $provider_maps = null;

	/**
	 * @var Connection_Locations|null
	 */
	private static $connection_locations = null;

	/**
	 * @return Provider_Map_Repository
	 */
	public static function provider_maps() {
		if ( null === self::$provider_maps ) {
			self::$provider_maps = new Option_Provider_Map_Repository();
		}
		return self::$provider_maps;
	}

	/**
	 * @param Provider_Map_Repository $maps Maps override (tests).
	 * @return void
	 */
	public static function set_provider_maps( Provider_Map_Repository $maps ) {
		self::$provider_maps = $maps;
	}

	/**
	 * @return Connection_Locations
	 */
	public static function connection_locations() {
		if ( null === self::$connection_locations ) {
			self::$connection_locations = new Connection_Locations( new Option_Connection_Repository() );
		}
		return self::$connection_locations;
	}

	/**
	 * @param Connection_Locations $locations Reader over other connection rows (tests).
	 * @return void
	 */
	public static function set_connection_locations( Connection_Locations $locations ) {
		self::$connection_locations = $locations;
	}
}
