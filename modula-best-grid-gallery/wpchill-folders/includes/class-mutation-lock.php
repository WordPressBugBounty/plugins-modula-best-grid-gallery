<?php
/** Reentrant per-site locks for file effects shared by ordinary and ability writers. */
namespace WPChill\Folders;

defined( 'ABSPATH' ) || exit;
final class Mutation_Lock {
	private static $held = array();
	/**
	 * @param string   $scope    Lock scope.
	 * @param callable $callback Work done under the lock.
	 * @param int      $wait     Seconds to wait for the lock (0: give up at once).
	 * @return mixed The callback's result, or wpchill_folders_operation_busy.
	 */
	public static function run( string $scope, callable $callback, int $wait = 10 ) {
		global $wpdb;
		// In-memory library consumers have no shared WordPress database.
		if ( ! isset( $wpdb ) ) {
			return $callback(); }
		$name = 'wpchill:' . substr( hash( 'sha256', ( defined( 'DB_NAME' ) ? DB_NAME : '' ) . ':' . $wpdb->prefix . ':' . $scope ), 0, 48 );
		if ( isset( self::$held[ $name ] ) ) {
			return $callback(); }
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- A connection-scoped SQL mutex cannot be cached.
		if ( '1' !== (string) $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, %d)', $name, $wait ) ) ) {
			return new \WP_Error( 'wpchill_folders_operation_busy', 'Another media operation is still running.', array( 'status' => 409 ) );
		}
		self::$held[ $name ] = true;
		try {
			return $callback(); } finally {
			unset( self::$held[ $name ] );
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- Release the mutex on this same connection.
			$wpdb->get_var( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', $name ) );
			}
	}
}
