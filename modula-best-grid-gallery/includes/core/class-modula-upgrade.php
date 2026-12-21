<?php
/**
 * Once-per-version cleanups after Modula Lite is updated.
 *
 * WordPress runs no activation hook on update, so the routine runs on the first
 * `init` of a request after the stored version differs from MODULA_LITE_VERSION.
 *
 * @package Modula
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Class Modula_Upgrade
 */
class Modula_Upgrade {

	/**
	 * Stored version option, reused from the activation check removed in the
	 * 2.x refactor: `array( 'upgraded_from' => string, 'current_version' => string )`.
	 * Autoloaded, so the per-request check is one cached read and a comparison.
	 * Uninstall already deletes it.
	 */
	const VERSION_OPTION = 'modula_version';

	/**
	 * Debug log channel for a cleanup that failed.
	 */
	const DEBUG_CHANNEL = 'upgrade.cleanup';

	/**
	 * Hook the routine. Called from modula_run(), so not when the version gate stops the plugin.
	 *
	 * @return void
	 */
	public static function register() {
		add_action( 'init', array( __CLASS__, 'maybe_run' ) );
	}

	/**
	 * Run the cleanups once for this version, then record it.
	 *
	 * Per site on multisite: the option and the uploads folder belong to the
	 * site, so each site runs its cleanups the first time it is visited after
	 * the update; there is no loop over sites.
	 *
	 * Two requests may run it at once; every cleanup is an idempotent delete or
	 * move (the debug log's under its own lock), so no lock is taken here.
	 *
	 * A failed cleanup does not hold the version back: it would otherwise be
	 * retried on every request. It is written to the debug log when logging is on.
	 *
	 * @return void
	 */
	public static function maybe_run() {
		$stored   = get_option( self::VERSION_OPTION, array() );
		$previous = ( is_array( $stored ) && isset( $stored['current_version'] ) ) ? (string) $stored['current_version'] : '';
		if ( MODULA_LITE_VERSION === $previous ) {
			return;
		}

		foreach ( self::cleanups() as $name => $cleanup ) {
			if ( ! call_user_func( $cleanup ) ) {
				Modula_Debug_Log::log_failure( self::DEBUG_CHANNEL, 'Upgrade cleanup failed.', array( 'cleanup' => $name ) );
			}
		}

		update_option(
			self::VERSION_OPTION,
			array(
				'upgraded_from'   => $previous,
				'current_version' => MODULA_LITE_VERSION,
			),
			true
		);
	}

	/**
	 * Cleanups by name. Each returns whether it is done (true when there was nothing to do).
	 *
	 * @return array<string, callable>
	 */
	private static function cleanups() {
		return array(
			// Ticket 20: the debug log's old fixed name stays fetchable until moved or removed.
			'legacy-debug-log' => array( __CLASS__, 'resolve_legacy_debug_log' ),
			// Ticket 15: earlier imports wrote this dump into the plugin folder.
			'import-file'      => array( __CLASS__, 'remove_import_file' ),
			// Ticket 03: the remote upsells, notices and partner list are no longer requested.
			'remote-upsells'   => array( __CLASS__, 'remove_remote_upsells' ),
		);
	}

	/**
	 * Unschedule the daily requests for remote promotions and notices, and
	 * delete what they stored. Another WPChill plugin with its own copy of
	 * those classes may schedule and store them again; that is its own code.
	 * Uninstall runs it as well.
	 *
	 * @return bool Whether both events are unscheduled.
	 */
	public static function remove_remote_upsells() {
		delete_option( 'wpchill_upsells_data' );
		delete_transient( 'wpchill_upsells_cache' );
		delete_transient( 'wpchill_all_partners' );

		$done = true;
		foreach ( array( 'wpchill_upsells_check', 'wpchill_notifications_remote' ) as $hook ) {
			// False only when the cron option could not be saved; 0 when nothing was scheduled.
			if ( false === wp_clear_scheduled_hook( $hook ) ) {
				$done = false;
			}
		}
		return $done;
	}

	/**
	 * @return bool
	 */
	private static function resolve_legacy_debug_log() {
		return Modula_Debug_Log::get_instance()->resolve_legacy_log();
	}

	/**
	 * @return bool
	 */
	private static function remove_import_file() {
		$file = MODULA_PATH . 'import_file.txt';
		if ( ! is_file( $file ) ) {
			return true;
		}
		wp_delete_file( $file );
		clearstatcache( true, $file );
		return ! is_file( $file );
	}
}
