<?php
/**
 * A short lock on galleries while their rows are read, checked and written
 * outside the editor (the Media Library's add, remove and Undo; the Content
 * page's item move and its Undo).
 *
 * Without it two such writes at the same moment each read a gallery, then
 * each write it back: the later write drops what the earlier one did, and
 * an item moved between two galleries can end up in neither.
 *
 * @package Modula
 */

namespace Modula\Media_Library;

defined( 'ABSPATH' ) || exit;

/**
 * One option row per locked gallery, taken with an atomic INSERT IGNORE (as
 * WordPress core's upgrader lock): add_option() checks before it inserts and
 * then updates on a duplicate key, so two requests could both "take" it.
 */
final class Gallery_Write_Lock {

	/** A lock older than this is taken over: its request died without releasing it. */
	const SECONDS = 30;

	/** Option name prefix; the gallery id follows. */
	const OPTION_PREFIX = 'modula_gallery_write_lock_';

	/**
	 * Galleries this request holds now: id => the lock's value. Not
	 * re-entrant: work that runs under a lock calls the writers' `_held`
	 * variants, never run() for a gallery it holds (that answers busy).
	 *
	 * @var array<int, string>
	 */
	private static $held = array();

	/**
	 * Run `$work` while holding every gallery's lock, taken in id order so two
	 * requests on the same pair cannot each wait for the other. A gallery
	 * another request holds refuses at once, writing nothing.
	 *
	 * @param int[]    $gallery_ids Galleries the work reads and writes.
	 * @param callable $work        Returns the work's result.
	 * @return mixed|\WP_Error The work's result, or `modula_gallery_busy` (409).
	 */
	public static function run( array $gallery_ids, callable $work ) {
		$taken = array();
		foreach ( self::ordered_ids( $gallery_ids ) as $gallery_id ) {
			$value = self::acquire( $gallery_id );
			if ( null === $value ) {
				self::release( $taken );
				return new \WP_Error(
					'modula_gallery_busy',
					__( 'This gallery is being changed somewhere else right now. Nothing was changed; try again in a moment.', 'modula-best-grid-gallery' ),
					array( 'status' => 409 )
				);
			}
			self::$held[ $gallery_id ] = $value;
			$taken[]                   = $gallery_id;
		}

		try {
			return $work();
		} finally {
			self::release( $taken );
		}
	}

	/**
	 * @param int[] $gallery_ids Gallery ids.
	 * @return int[] Positive ids, once each, ascending.
	 */
	private static function ordered_ids( array $gallery_ids ) {
		$ids = array_values( array_unique( array_filter( array_map( 'intval', $gallery_ids ) ) ) );
		sort( $ids );
		return $ids;
	}

	/**
	 * Take one gallery's lock, or take over one whose time ran out.
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return string|null The lock's value (its expiry and a unique token), or null when another request holds it.
	 */
	private static function acquire( $gallery_id ) {
		$name  = self::OPTION_PREFIX . $gallery_id;
		$value = ( time() + self::SECONDS ) . ':' . wp_generate_uuid4();
		if ( self::insert( $name, $value ) ) {
			return $value;
		}

		$current = self::read( $name );
		if ( null === $current || (int) $current >= time() ) {
			return null;
		}
		// Expired: remove exactly that stale value, so two requests taking it
		// over at once cannot both succeed; the insert decides.
		self::delete( $name, $current );
		return self::insert( $name, $value ) ? $value : null;
	}

	/**
	 * @param int[] $gallery_ids Galleries whose lock this request took.
	 * @return void
	 */
	private static function release( array $gallery_ids ) {
		foreach ( $gallery_ids as $gallery_id ) {
			self::delete( self::OPTION_PREFIX . $gallery_id, self::$held[ $gallery_id ] );
			unset( self::$held[ $gallery_id ] );
		}
	}

	// The three statements below go to the options table directly: the lock
	// needs an insert that fails when the row exists, which no options API
	// offers, and must not be served from the object cache.

	/**
	 * @param string $name  Option name.
	 * @param string $value Lock value.
	 * @return bool Whether this request inserted the row.
	 */
	private static function insert( $name, $value ) {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- atomic lock row (see above).
		return 1 === (int) $wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO {$wpdb->options} ( option_name, option_value, autoload ) VALUES ( %s, %s, 'no' )", $name, $value ) );
	}

	/**
	 * @param string $name Option name.
	 * @return string|null The lock's value, or null when there is none.
	 */
	private static function read( $name ) {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- atomic lock row (see above).
		$value = $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $name ) );
		return null === $value ? null : (string) $value;
	}

	/**
	 * Remove the lock row only while it still holds this value.
	 *
	 * @param string $name  Option name.
	 * @param string $value Lock value.
	 * @return void
	 */
	private static function delete( $name, $value ) {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- atomic lock row (see above).
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name = %s AND option_value = %s", $name, $value ) );
	}
}
