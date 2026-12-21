<?php
/**
 * Modula Debug Log service.
 *
 * Support-facing JSON Lines failure log enabled from Diagnostics.
 *
 * @package Modula
 */

// Exit if accessed directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Class Modula_Debug_Log
 */
class Modula_Debug_Log {

	/**
	 * Option key for enable/expiry state.
	 */
	const OPTION_KEY = 'modula_debug_log';

	/**
	 * Relative directory under uploads basedir.
	 */
	const DIR_NAME = 'modula/debug';

	/**
	 * Name of the downloaded log, and the fixed on-disk name logs had before
	 * the per-site token (still looked for, so an old log can be moved).
	 */
	const FILE_NAME = 'modula-debug.jsonl';

	/**
	 * Option holding the per-site random token in the on-disk log name.
	 *
	 * The token keeps the log's URL unguessable on servers that ignore the
	 * folder's .htaccess (nginx, for example).
	 */
	const TOKEN_OPTION_KEY = 'modula_debug_log_token';

	/**
	 * Length of the file name token.
	 */
	const TOKEN_LENGTH = 32;

	/**
	 * Folder .htaccess: deny in Apache 2.4 and 2.2 syntax.
	 */
	const HTACCESS_RULES = "<IfModule mod_authz_core.c>\n\tRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n\tOrder deny,allow\n\tDeny from all\n</IfModule>\n";

	/**
	 * Max log size in bytes (~2 MB).
	 */
	const MAX_BYTES = 2097152;

	/**
	 * Enable window in days.
	 */
	const TTL_DAYS = 7;

	/**
	 * Failure channel: general-settings REST.
	 */
	const CHANNEL_SETTINGS_REST = 'settings.rest';

	/**
	 * Failure channel: gallery settings / items persist.
	 */
	const CHANNEL_GALLERY_PERSIST = 'gallery.persist';

	/**
	 * Failure channel: shortcode / visitor bootstrap.
	 */
	const CHANNEL_SHORTCODE_BOOTSTRAP = 'shortcode.bootstrap';

	/**
	 * Failure channel: album settings / members persist (Pro).
	 */
	const CHANNEL_ALBUM_PERSIST = 'album.persist';

	/**
	 * Context keys that must never be stored.
	 *
	 * @var string[]
	 */
	const FORBIDDEN_CONTEXT_KEYS = array(
		'body',
		'request_body',
		'password',
		'pass',
		'token',
		'access_token',
		'refresh_token',
		'authorization',
		'auth',
		'nonce',
		'cookie',
		'cookies',
	);

	/**
	 * Singleton.
	 *
	 * @var Modula_Debug_Log|null
	 */
	private static $instance = null;

	/**
	 * @return Modula_Debug_Log
	 */
	public static function get_instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * Reset singleton (CLI tests only).
	 *
	 * @return void
	 */
	public static function reset_instance_for_tests() {
		self::$instance = null;
	}

	/**
	 * Thin failure write for call sites (no-op when inactive).
	 *
	 * @param string               $channel Channel id.
	 * @param string               $message Message.
	 * @param array<string, mixed> $context Optional context.
	 * @return void
	 */
	public static function log_failure( $channel, $message, $context = array() ) {
		self::get_instance()->write( 'error', $channel, $message, $context );
	}

	/**
	 * Serialize existing admin commands, log writers and revision-protected abilities.
	 *
	 * @param callable $callback Work performed under the site Diagnostics lock.
	 * @return mixed
	 */
	public function with_lock( callable $callback ) {
		global $wpdb;
		$name = 'modula_debug_' . substr( hash( 'sha256', DB_NAME . ':' . $wpdb->options ), 0, 40 );
		// MySQL named locks are recursive only on newer servers; keep nesting in this instance.
		if ( $this->lock_depth > 0 ) { return $callback(); }
		if ( '1' !== (string) $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, 2)', $name ) ) ) {
			throw new RuntimeException( 'Diagnostics is busy.' );
		}
		++$this->lock_depth;
		wp_cache_delete( self::OPTION_KEY, 'options' );
		wp_cache_delete( 'alloptions', 'options' );
		wp_cache_delete( 'notoptions', 'options' );
		try { return $callback(); }
		finally { --$this->lock_depth; $wpdb->get_var( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', $name ) ); }
	}
	private $lock_depth = 0;

	public function is_active() {
		$state = $this->get_state();
		if ( empty( $state['enabled'] ) ) {
			return false;
		}
		$expires = isset( $state['expires_at'] ) ? (int) $state['expires_at'] : 0;
		if ( $expires > 0 && $this->now() >= $expires ) {
			return false;
		}
		return true;
	}

	/**
	 * Enable logging for TTL_DAYS from now.
	 *
	 * @return bool Whether the command completed.
	 */
	public function enable() {
		try {
			$this->with_lock( function () { $this->enable_locked(); } );
			return true;
		} catch ( Throwable $error ) { return false; }
	}
	private function enable_locked() {
		$now = $this->now();
		$this->save_state(
			array(
				'enabled'    => true,
				'expires_at' => $now + ( self::TTL_DAYS * DAY_IN_SECONDS ),
			)
		);
		if ( '' === $this->ensure_storage() ) { throw new RuntimeException( 'Log storage unavailable.' ); }
	}

	/**
	 * Disable logging; keep existing file.
	 *
	 * @return bool Whether the command completed.
	 */
	public function disable() {
		try {
			$this->with_lock( function () { $this->disable_locked(); } );
			return true;
		} catch ( Throwable $error ) { return false; }
	}
	private function disable_locked() {
		$state               = $this->get_state();
		$state['enabled']    = false;
		$state['expires_at'] = isset( $state['expires_at'] ) ? (int) $state['expires_at'] : 0;
		$this->save_state( $state );
	}

	/**
	 * Append one debug log entry when active.
	 *
	 * @param string               $level   Level (e.g. error).
	 * @param string               $channel Channel id.
	 * @param string               $message Message.
	 * @param array<string, mixed> $context Optional context.
	 * @return void
	 */
	public function write( $level, $channel, $message, $context = array() ) {
		if ( ! $this->is_active() ) { return; }
		try { $this->with_lock( function () use ( $level, $channel, $message, $context ) { return $this->write_locked( $level, $channel, $message, $context ); } ); } catch ( Throwable $error ) { /* Logging must never break the caller. */ }
	}
	private function write_locked( $level, $channel, $message, $context = array() ) {
		if ( ! $this->is_active() ) {
			return;
		}

		try {
			$path = $this->ensure_storage();
			if ( '' === $path ) {
				return;
			}

			$entry = array(
				'ts'      => gmdate( 'c', $this->now() ),
				'level'   => sanitize_key( (string) $level ),
				'channel' => $this->sanitize_channel( $channel ),
				'message' => $this->sanitize_message( $message ),
			);

			$clean = $this->sanitize_context( $context );
			if ( ! empty( $clean ) ) {
				$entry['context'] = $clean;
			}

			$line = wp_json_encode( $entry );
			if ( ! is_string( $line ) || '' === $line ) {
				return;
			}
			$line .= "\n";

			$this->append_line( $path, $line );
		} catch ( Throwable $e ) {
			unset( $e );
			// Quiet: never break the originating request.
		}
	}

	/**
	 * Status for Diagnostics.
	 *
	 * @return array{active:bool,enabled:bool,expires_at:int,size:int,has_file:bool}
	 */
	public function get_status() {
		$state   = $this->get_state();
		$path    = $this->get_log_path();
		if ( '' !== $path ) { clearstatcache( true, $path ); }
		$has     = ( '' !== $path && is_file( $path ) );
		$size    = $has ? (int) filesize( $path ) : 0;
		$expires = isset( $state['expires_at'] ) ? (int) $state['expires_at'] : 0;

		return array(
			'active'     => $this->is_active(),
			'enabled'    => ! empty( $state['enabled'] ),
			'expires_at' => $expires,
			'size'       => $size,
			'has_file'   => $has && $size > 0,
		);
	}

	/**
	 * Download payload for authenticated admin transport.
	 *
	 * @return array{body:string,filename:string,filesize:int}|null
	 */
	public function get_download_payload( $max_bytes = null ) {
		$path = $this->get_log_path();
		if ( '' === $path || ! is_file( $path ) ) {
			return null;
		}
		$body = null === $max_bytes ? file_get_contents( $path ) : file_get_contents( $path, false, null, 0, $max_bytes + 1 );
		if ( null !== $max_bytes && is_string( $body ) && strlen( $body ) > $max_bytes ) { throw new RuntimeException( 'Log size limit exceeded.' ); }
		if ( false === $body ) {
			return null;
		}
		return array(
			'body'     => $body,
			'filename' => self::FILE_NAME,
			'filesize' => strlen( $body ),
		);
	}

	/**
	 * Clear the log file without re-enabling.
	 *
	 * @return bool Whether the command completed.
	 */
	public function clear() {
		try {
			$this->with_lock( function () { $this->clear_locked(); } );
			return true;
		} catch ( Throwable $error ) { return false; }
	}
	private function clear_locked() {
		// A log left under the old fixed name goes too: with no token yet nothing else removes it while logging is off.
		foreach ( array( $this->get_log_path(), $this->get_legacy_log_path() ) as $path ) {
			if ( '' === $path || ! is_file( $path ) ) {
				continue;
			}
			// phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink -- CLI-safe clear; a failed delete must throw, and wp_delete_file()'s filter could skip it.
			if ( ! @unlink( $path ) ) { throw new RuntimeException( 'Log clear unconfirmed.' ); }
		}
	}

	/**
	 * @return array{enabled:bool,expires_at:int}
	 */
	private function get_state() {
		$raw = get_option( self::OPTION_KEY, array() );
		if ( ! is_array( $raw ) ) {
			$raw = array();
		}
		return array(
			'enabled'    => ! empty( $raw['enabled'] ),
			'expires_at' => isset( $raw['expires_at'] ) ? (int) $raw['expires_at'] : 0,
		);
	}

	/**
	 * @param array{enabled?:bool,expires_at?:int} $state State.
	 * @return void
	 */
	private function save_state( $state ) {
		update_option(
			self::OPTION_KEY,
			array(
				'enabled'    => ! empty( $state['enabled'] ),
				'expires_at' => isset( $state['expires_at'] ) ? (int) $state['expires_at'] : 0,
			),
			false
		);
	}

	/**
	 * Absolute path to the JSONL file, or empty when uploads or the token are unavailable.
	 *
	 * The only place the on-disk name is built. Reads never create the token,
	 * so Diagnostics status and download never write.
	 *
	 * @return string
	 */
	private function get_log_path() {
		$dir   = $this->get_dir_path();
		$token = $this->get_token();
		if ( '' === $dir || '' === $token ) {
			return '';
		}
		return $dir . '/modula-debug-' . $token . '.jsonl';
	}

	/**
	 * Absolute path of the log under the fixed name older versions used, or empty when uploads are unavailable.
	 *
	 * @return string
	 */
	private function get_legacy_log_path() {
		$dir = $this->get_dir_path();
		return '' === $dir ? '' : $dir . '/' . self::FILE_NAME;
	}

	/**
	 * Stored file name token, or empty when none (or a malformed one) is stored.
	 *
	 * @return string
	 */
	private function get_token() {
		$token = get_option( self::TOKEN_OPTION_KEY, '' );
		if ( ! is_string( $token ) || 1 !== preg_match( '/^[A-Za-z0-9]{16,64}$/', $token ) ) {
			return '';
		}
		return $token;
	}

	/**
	 * Stored token, generating and storing one when missing.
	 *
	 * @return string Token, or empty when it could not be stored.
	 */
	private function ensure_token() {
		$token = $this->get_token();
		if ( '' !== $token ) {
			return $token;
		}
		$token = wp_generate_password( self::TOKEN_LENGTH, false, false );
		if ( ! update_option( self::TOKEN_OPTION_KEY, $token, false ) ) {
			return '';
		}
		return $token;
	}

	/**
	 * Directory for the log file.
	 *
	 * @return string
	 */
	private function get_dir_path() {
		$uploads = wp_upload_dir( null, false );
		if ( ! empty( $uploads['error'] ) || empty( $uploads['basedir'] ) ) {
			return '';
		}
		return trailingslashit( $uploads['basedir'] ) . self::DIR_NAME;
	}

	/**
	 * Ensure directory + protection files exist; return log file path.
	 *
	 * @return string
	 */
	private function ensure_storage() {
		$dir = $this->get_dir_path();
		if ( '' === $dir ) {
			return '';
		}
		if ( ! is_dir( $dir ) && ! wp_mkdir_p( $dir ) ) {
			return '';
		}
		$this->write_protection_files( $dir );
		if ( ! is_file( $dir . '/index.php' ) || ! is_file( $dir . '/.htaccess' ) ) { return ''; }
		if ( '' === $this->ensure_token() ) {
			return '';
		}
		$path = $this->get_log_path();
		// An old log still at its guessable URL means storage is not ready: enable reports it.
		if ( ! $this->move_legacy_log( $dir, $path ) ) {
			return '';
		}
		return $path;
	}

	/**
	 * Move a log left under the old fixed name to the tokened path, so its URL stops answering.
	 *
	 * When a tokened log already exists, the old one is removed instead.
	 *
	 * @param string $dir  Directory.
	 * @param string $path Tokened log path.
	 * @return bool Whether no log is left under the old name.
	 */
	private function move_legacy_log( $dir, $path ) {
		$legacy = $this->get_legacy_log_path();
		if ( '' === $legacy || ! is_file( $legacy ) ) {
			return true;
		}
		if ( ! wp_is_writable( $dir ) ) {
			return false;
		}
		// phpcs:ignore WordPress.WP.AlternativeFunctions.rename_rename -- Same-folder move of the plugin's own file.
		if ( ! is_file( $path ) && rename( $legacy, $path ) ) {
			return true;
		}
		return $this->delete_legacy_log( $legacy );
	}

	/**
	 * @param string $legacy Old fixed-name log path.
	 * @return bool Whether the file is gone (wp_delete_file() itself reports nothing).
	 */
	private function delete_legacy_log( $legacy ) {
		wp_delete_file( $legacy );
		clearstatcache( true, $legacy );
		return ! is_file( $legacy );
	}

	/**
	 * Deal with a log left under the old fixed name, for the upgrade routine.
	 *
	 * Logging on: moved to the tokened name, as enable and write do. Logging off:
	 * removed, with the tokened log kept. With no old file nothing is created,
	 * neither the folder nor the token.
	 *
	 * @return bool Whether no log is left under the old name.
	 */
	public function resolve_legacy_log() {
		$legacy = $this->get_legacy_log_path();
		if ( '' === $legacy || ! is_file( $legacy ) ) {
			return true;
		}
		try {
			return (bool) $this->with_lock(
				function () {
					return $this->resolve_legacy_log_locked();
				}
			);
		} catch ( Throwable $error ) {
			return false;
		}
	}

	/**
	 * @return bool Whether no log is left under the old name.
	 */
	private function resolve_legacy_log_locked() {
		if ( $this->is_active() ) {
			return '' !== $this->ensure_storage();
		}
		$legacy = $this->get_legacy_log_path();
		if ( ! is_file( $legacy ) ) {
			return true;
		}
		return $this->delete_legacy_log( $legacy );
	}

	/**
	 * @param string $dir Directory.
	 * @return void
	 */
	private function write_protection_files( $dir ) {
		$index = trailingslashit( $dir ) . 'index.php';
		if ( ! is_file( $index ) ) {
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
			@file_put_contents( $index, "<?php\n// Silence is golden.\n" );
		}
		// Rewritten when it differs, so a folder protected by an older version gets the 2.4 rule too.
		$htaccess = trailingslashit( $dir ) . '.htaccess';
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Local file.
		if ( ! is_file( $htaccess ) || self::HTACCESS_RULES !== file_get_contents( $htaccess ) ) {
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
			@file_put_contents( $htaccess, self::HTACCESS_RULES );
		}
	}

	/**
	 * Remove the log folder's files, the folder when empty, and the token option (uninstall).
	 *
	 * Every `modula-debug*.jsonl` goes, so a log orphaned by a deleted token is removed too.
	 *
	 * @return void
	 */
	public static function delete_storage() {
		self::get_instance()->delete_log_folder();
		delete_option( self::TOKEN_OPTION_KEY );
	}

	/**
	 * @return void
	 */
	private function delete_log_folder() {
		$dir = $this->get_dir_path();
		if ( '' === $dir || ! is_dir( $dir ) ) {
			return;
		}
		$logs  = glob( $dir . '/modula-debug*.jsonl' );
		$files = array_merge( is_array( $logs ) ? $logs : array(), array( $dir . '/index.php', $dir . '/.htaccess' ) );
		foreach ( $files as $file ) {
			if ( is_file( $file ) ) {
				wp_delete_file( $file );
			}
		}
		if ( array( '.', '..' ) === array_values( (array) scandir( $dir ) ) ) {
			rmdir( $dir ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_rmdir -- The plugin's own, now empty folder.
		}
	}

	/**
	 * @param mixed $channel Channel.
	 * @return string
	 */
	private function sanitize_channel( $channel ) {
		$channel = sanitize_text_field( (string) $channel );
		if ( strlen( $channel ) > 100 ) {
			$channel = substr( $channel, 0, 100 );
		}
		return $channel;
	}

	/**
	 * @param mixed $message Message.
	 * @return string
	 */
	private function sanitize_message( $message ) {
		$message = sanitize_text_field( (string) $message );
		if ( strlen( $message ) > 1000 ) {
			$message = substr( $message, 0, 1000 );
		}
		return $message;
	}

	/**
	 * @param string $key Normalized context key.
	 * @return bool
	 */
	private function is_forbidden_context_key( $key ) {
		if ( in_array( $key, self::FORBIDDEN_CONTEXT_KEYS, true ) ) {
			return true;
		}
		foreach ( array( 'password', 'passwd', 'token', 'secret', 'authorization', 'cookie' ) as $needle ) {
			if ( false !== strpos( $key, $needle ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Heuristic: drop values that look like embedded secrets.
	 *
	 * @param string $value Value.
	 * @return bool
	 */
	private function string_looks_like_secret( $value ) {
		if ( preg_match( '/(password|passwd|secret|access_token|refresh_token)\s*[:=]/i', $value ) ) {
			return true;
		}
		if ( preg_match( '/^Bearer\s+\S+/i', $value ) ) {
			return true;
		}
		return false;
	}

	/**
	 * @param array<string, mixed> $context Context.
	 * @return array<string, mixed>
	 */
	private function sanitize_context( $context ) {
		if ( ! is_array( $context ) ) {
			return array();
		}
		$out = array();
		foreach ( $context as $key => $value ) {
			$normalized_key = is_string( $key ) ? strtolower( $key ) : (string) $key;
			if ( $this->is_forbidden_context_key( $normalized_key ) ) {
				continue;
			}
			if ( is_array( $value ) || is_object( $value ) ) {
				continue;
			}
			if ( is_string( $value ) ) {
				if ( $this->string_looks_like_secret( $value ) ) {
					continue;
				}
				if ( strlen( $value ) > 500 ) {
					$value = substr( $value, 0, 500 );
				}
			}
			$out[ $normalized_key ] = $value;
		}
		return $out;
	}

	/**
	 * @param string $path Path.
	 * @param string $line Line including newline.
	 * @return void
	 */
	private function append_line( $path, $line ) {
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		$result = @file_put_contents( $path, $line, FILE_APPEND | LOCK_EX );
		if ( false === $result ) {
			return;
		}
		$this->maybe_truncate( $path );
	}

	/**
	 * Keep newest bytes under MAX_BYTES.
	 *
	 * @param string $path Path.
	 * @return void
	 */
	private function maybe_truncate( $path ) {
		$size = @filesize( $path );
		if ( false === $size || $size <= self::MAX_BYTES ) {
			return;
		}
		$contents = @file_get_contents( $path );
		if ( false === $contents || '' === $contents ) {
			return;
		}
		$keep = substr( $contents, -1 * self::MAX_BYTES );
		$nl   = strpos( $keep, "\n" );
		if ( false !== $nl && $nl < strlen( $keep ) - 1 ) {
			$keep = substr( $keep, $nl + 1 );
		}
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		@file_put_contents( $path, $keep, LOCK_EX );
	}

	/**
	 * @return int
	 */
	private function now() {
		return (int) apply_filters( 'modula_debug_log_now', time() );
	}
}
