<?php
/**
 * Moving a gallery's items to another gallery from the Content page's
 * photos pane (content-folders ticket 15), removing them from it (ticket
 * 20), and their Undo.
 *
 * The one owner of "move items between galleries" and "remove items from a
 * gallery" for this page: the page only calls it. Both share one rule for
 * the gallery (refusal()), one check of the pane's items (place and id) and
 * the gallery write lock. Galleries are written through the Media Library's
 * gallery writer (Gallery_Changes::write() and remove_rows(), the Beta write
 * path the editor's save uses) and its Undo store; there is no other way to
 * write a gallery's items here.
 *
 * @package Modula
 */

namespace Modula\Gallery_Folders;

use Modula\Media_Library\Galleries_Section;
use Modula\Media_Library\Gallery_Changes;
use Modula\Media_Library\Gallery_Write_Lock;
use Modula\V2\Beta_Settings;
use Modula\V2\Gallery_Change_Policy;
use Modula\V2\Rest\Listing_Gallery_Items;

defined( 'ABSPATH' ) || exit;

/**
 * Items out of one gallery and onto the end of another, as the same rows.
 */
final class Gallery_Item_Move {

	/** Most items one move takes. */
	const LIMIT = 200;

	/**
	 * Why items cannot move out of or into this gallery for this user: it is
	 * not a live gallery the user may edit, it is a classic gallery (changed
	 * in its own editor) or its change policy refuses moves (a gallery that
	 * follows a bind target takes its items from there). The one rule for the
	 * pane's checkboxes, the menu's targets, a sidebar row taking a drop, the
	 * move and a removal from the gallery.
	 *
	 * @param int             $gallery_id Gallery post ID.
	 * @param \WP_User|object $user       Current user.
	 * @return \WP_Error|null The refusal, or null when items may move.
	 */
	public static function refusal( $gallery_id, $user ) {
		$gallery_id = (int) $gallery_id;
		switch ( self::refusal_reason( $gallery_id, $user ) ) {
			case 'forbidden':
				return new \WP_Error(
					'modula_items_move_forbidden',
					__( 'You cannot change this gallery.', 'modula-best-grid-gallery' ),
					array( 'status' => 403 )
				);
			case 'classic':
				return new \WP_Error(
					'modula_items_move_classic',
					__( 'Classic galleries are changed in their own editor.', 'modula-best-grid-gallery' ),
					array( 'status' => 409 )
				);
			case 'policy':
				// The code predates the policy; the Content page reads it.
				return new \WP_Error( 'modula_items_move_bound', self::policy_move_refusal( $gallery_id ), array( 'status' => 409 ) );
		}
		return null;
	}

	/**
	 * @param int $gallery_id Gallery post ID whose change policy refuses moves.
	 * @return string The policy's words for it, or Lite's own when it gives none.
	 */
	private static function policy_move_refusal( $gallery_id ) {
		$policy = Gallery_Change_Policy::for_gallery( $gallery_id );
		if ( null !== $policy && '' !== $policy['move_refusal'] ) {
			return $policy['move_refusal'];
		}
		return __( 'This gallery\'s items cannot be moved or removed here.', 'modula-best-grid-gallery' );
	}

	/**
	 * Whether items may move out of or into this gallery for this user:
	 * refusal()'s rule without wording it, for lists (the sidebar's rows, the
	 * menu's targets) that only need the answer.
	 *
	 * @param int             $gallery_id Gallery post ID.
	 * @param \WP_User|object $user       Current user.
	 * @return bool
	 */
	public static function can_move( $gallery_id, $user ) {
		return null === self::refusal_reason( (int) $gallery_id, $user );
	}

	/**
	 * @param int             $gallery_id Gallery post ID.
	 * @param \WP_User|object $user       Current user.
	 * @return string|null forbidden, classic or policy; null when items may move.
	 */
	private static function refusal_reason( $gallery_id, $user ) {
		if ( $gallery_id < 1 || 0 === Galleries_Section::listed_gallery_id( (string) $gallery_id, $user ) ) {
			return 'forbidden';
		}
		if ( ! Beta_Settings::is_beta_gallery( $gallery_id ) ) {
			return 'classic';
		}
		$policy = Gallery_Change_Policy::for_gallery( $gallery_id );
		return null === $policy || $policy['moves'] ? null : 'policy';
	}

	/**
	 * Move items to the end of another gallery, in the order sent. An item
	 * whose id the target already holds (or that this move already carries)
	 * stays in the source. Everything is checked before the first write; the
	 * target is written before the source, so a failure never loses an item,
	 * and a failed source write puts the target back.
	 *
	 * @param int             $source_id Gallery the items leave.
	 * @param int             $target_id Gallery they join.
	 * @param mixed           $items     `[{ position, id }]`: each item's place in the photos pane and its id there.
	 * @param \WP_User|object $user      Current user.
	 * @return array|\WP_Error `{ moved, kept, undo, target: { id, title } }`; undo is a token or null.
	 *         `modula_gallery_busy` (409) while another write holds either gallery.
	 */
	public static function move( $source_id, $target_id, $items, $user ) {
		$source_id = (int) $source_id;
		$target_id = (int) $target_id;
		// Both galleries are held from their read to their write, so a move
		// the other way (or a Media Library change) cannot write in between.
		return Gallery_Write_Lock::run(
			array( $source_id, $target_id ),
			static function () use ( $source_id, $target_id, $items, $user ) {
				return self::move_locked( $source_id, $target_id, $items, $user );
			}
		);
	}

	/**
	 * move(), while both galleries are locked.
	 *
	 * @param int             $source_id Gallery the items leave.
	 * @param int             $target_id Gallery they join.
	 * @param mixed           $items     `[{ position, id }]`.
	 * @param \WP_User|object $user      Current user.
	 * @return array|\WP_Error
	 */
	private static function move_locked( $source_id, $target_id, $items, $user ) {
		$refusal = self::galleries_refusal( $source_id, $target_id, $user );
		if ( null !== $refusal ) {
			return $refusal;
		}
		$picked = self::picked_items( $items );
		if ( is_wp_error( $picked ) ) {
			return $picked;
		}

		$source_rows = array_values( Galleries_Section::stored_rows( $source_id ) );
		$indexes     = self::stored_indexes( $source_rows, $picked );
		if ( is_wp_error( $indexes ) ) {
			return $indexes;
		}
		$target_rows = array_values( Galleries_Section::stored_rows( $target_id ) );
		$leaving     = self::leaving_indexes( $source_rows, $indexes, $target_rows );
		$result      = array(
			'moved'  => count( $leaving ),
			'kept'   => count( $indexes ) - count( $leaving ),
			'undo'   => null,
			'target' => array(
				'id'    => $target_id,
				'title' => Galleries_Section::title( $target_id ),
			),
		);
		if ( array() === $leaving ) {
			return $result;
		}

		$undo = self::write_both( $source_id, $source_rows, $target_id, $target_rows, $leaving, $user );
		if ( is_wp_error( $undo ) ) {
			return $undo;
		}
		// Undo needs both galleries' own tokens.
		$can_undo       = null !== $undo['source_undo'] && null !== $undo['target_undo'];
		$result['undo'] = $can_undo ? self::remember( array_merge( $undo, array( 'count' => count( $leaving ) ) ), $user ) : null;
		return $result;
	}

	/**
	 * Undo a move: the source's rows go back as they were (every item at its
	 * old position), then the target's. Refused, writing nothing, when either
	 * gallery changed since; the source goes first, so a failure never loses
	 * an item.
	 *
	 * @param mixed           $token The token move() returned, as the browser sent it back.
	 * @param \WP_User|object $user  Current user.
	 * @return array|\WP_Error `{ restored }`: how many items went back.
	 */
	public static function undo( $token, $user ) {
		$record = self::remembered( $token, $user, self::MOVE_KEYS );
		if ( null === $record ) {
			return new \WP_Error(
				'modula_items_move_undo_expired',
				__( 'This move can no longer be undone.', 'modula-best-grid-gallery' ),
				array( 'status' => 410 )
			);
		}
		return Gallery_Write_Lock::run(
			array( (int) $record['source_id'], (int) $record['target_id'] ),
			static function () use ( $token, $record, $user ) {
				return self::undo_locked( $token, $record, $user );
			}
		);
	}

	/**
	 * undo(), while both galleries are locked.
	 *
	 * @param string          $token  The move's Undo token.
	 * @param array           $record The remembered move.
	 * @param \WP_User|object $user   Current user.
	 * @return array|\WP_Error
	 */
	private static function undo_locked( $token, array $record, $user ) {
		// Read again under the lock: another tab may have spent the token.
		if ( null === self::remembered( $token, $user, self::MOVE_KEYS ) ) {
			return new \WP_Error(
				'modula_items_move_undo_expired',
				__( 'This move can no longer be undone.', 'modula-best-grid-gallery' ),
				array( 'status' => 410 )
			);
		}
		$refusal = self::undo_refusal( $record, $user );
		if ( null !== $refusal ) {
			return $refusal;
		}

		$source = Gallery_Changes::undo_held( (string) $record['source_id'], $record['source_undo'], $user );
		if ( is_wp_error( $source ) ) {
			return $source;
		}
		// The source is back either way, so the move's token is spent.
		delete_transient( self::undo_key( $token, $user ) );
		$target = Gallery_Changes::undo_held( (string) $record['target_id'], $record['target_undo'], $user );
		if ( is_wp_error( $target ) ) {
			return new \WP_Error(
				'modula_items_move_undo_partial',
				sprintf(
					/* translators: 1: the gallery the items came from, 2: the gallery they were moved to. */
					__( 'The items are back in “%1$s”, but could not be taken out of “%2$s”. Nothing was lost: remove them from “%2$s” in its editor.', 'modula-best-grid-gallery' ),
					Galleries_Section::title( $record['source_id'] ),
					Galleries_Section::title( $record['target_id'] )
				),
				array( 'status' => 500 )
			);
		}
		return array( 'restored' => (int) $record['count'] );
	}

	/**
	 * Remove items from a gallery (content-folders ticket 20): the photos
	 * pane's "Remove from gallery". The same rule, item check and lock as a
	 * move's source; the rows are taken out by place through the Media
	 * Library's remover (Gallery_Changes::remove_rows()). Files stay in the
	 * Media Library and in every other gallery.
	 *
	 * @param int             $gallery_id Gallery the items leave.
	 * @param mixed           $items      `[{ position, id }]`: each item's place in the photos pane and its id there.
	 * @param \WP_User|object $user       Current user.
	 * @return array|\WP_Error `{ removed, undo }`; undo is a token or null.
	 *         `modula_gallery_busy` (409) while another write holds the gallery.
	 */
	public static function remove( $gallery_id, $items, $user ) {
		$gallery_id = (int) $gallery_id;
		return Gallery_Write_Lock::run(
			array( $gallery_id ),
			static function () use ( $gallery_id, $items, $user ) {
				return self::remove_locked( $gallery_id, $items, $user );
			}
		);
	}

	/**
	 * remove(), while the gallery is locked.
	 *
	 * @param int             $gallery_id Gallery the items leave.
	 * @param mixed           $items      `[{ position, id }]`.
	 * @param \WP_User|object $user       Current user.
	 * @return array|\WP_Error
	 */
	private static function remove_locked( $gallery_id, $items, $user ) {
		$refusal = self::refusal( $gallery_id, $user );
		if ( null !== $refusal ) {
			return $refusal;
		}
		$picked = self::picked_items( $items );
		if ( is_wp_error( $picked ) ) {
			return $picked;
		}
		$rows    = array_values( Galleries_Section::stored_rows( $gallery_id ) );
		$indexes = self::stored_indexes( $rows, $picked );
		if ( is_wp_error( $indexes ) ) {
			return $indexes;
		}

		$undo = Gallery_Changes::remove_rows( $gallery_id, $rows, $indexes, $user, 'move' );
		if ( is_wp_error( $undo ) ) {
			return $undo;
		}
		$record = array(
			'gallery_id'   => $gallery_id,
			'gallery_undo' => $undo,
			'count'        => count( $indexes ),
		);
		return array(
			'removed' => count( $indexes ),
			'undo'    => null === $undo ? null : self::remember( $record, $user ),
		);
	}

	/**
	 * Undo a removal: the gallery's rows go back as they were (every item at
	 * its old position, a Freeform tile at its old place). Refused, writing
	 * nothing, when the gallery changed since or items may no longer be
	 * changed in it.
	 *
	 * @param mixed           $token The token remove() returned, as the browser sent it back.
	 * @param \WP_User|object $user  Current user.
	 * @return array|\WP_Error `{ restored }`: how many items went back.
	 */
	public static function undo_removal( $token, $user ) {
		$record = self::remembered( $token, $user, self::REMOVAL_KEYS );
		if ( null === $record ) {
			return self::removal_undo_expired();
		}
		return Gallery_Write_Lock::run(
			array( (int) $record['gallery_id'] ),
			static function () use ( $token, $record, $user ) {
				return self::undo_removal_locked( $token, $record, $user );
			}
		);
	}

	/**
	 * undo_removal(), while the gallery is locked.
	 *
	 * @param string          $token  The removal's Undo token.
	 * @param array           $record The remembered removal.
	 * @param \WP_User|object $user   Current user.
	 * @return array|\WP_Error
	 */
	private static function undo_removal_locked( $token, array $record, $user ) {
		// Read again under the lock: another tab may have spent the token.
		if ( null === self::remembered( $token, $user, self::REMOVAL_KEYS ) ) {
			return self::removal_undo_expired();
		}
		$gallery_id = (int) $record['gallery_id'];
		$refusal    = self::refusal( $gallery_id, $user );
		if ( null !== $refusal ) {
			return $refusal;
		}
		$restored = Gallery_Changes::undo_held( (string) $gallery_id, $record['gallery_undo'], $user );
		if ( is_wp_error( $restored ) ) {
			return $restored;
		}
		delete_transient( self::undo_key( $token, $user ) );
		return array( 'restored' => (int) $record['count'] );
	}

	/**
	 * @return \WP_Error A removal's Undo that is spent, expired or not this user's.
	 */
	private static function removal_undo_expired() {
		return new \WP_Error(
			'modula_items_remove_undo_expired',
			__( 'This removal can no longer be undone.', 'modula-best-grid-gallery' ),
			array( 'status' => 410 )
		);
	}

	/**
	 * "Move to gallery" choices: the galleries the user may move items into,
	 * from the Content page's Galleries section (ticket 18: one list for the
	 * section, its drop targets and this menu: the first galleries by title,
	 * or a title search), without the source.
	 *
	 * @param int             $source_id The gallery the items leave.
	 * @param string          $search    Typed text; '' for the default list.
	 * @param \WP_User|object $user      Current user.
	 * @return array<int, array{id: int, title: string}> By title.
	 */
	public static function targets( $source_id, $search, $user ) {
		$targets = array();
		foreach ( Content_Galleries_Section::gallery_ids( $user, trim( (string) $search ) ) as $gallery_id ) {
			if ( (int) $source_id === $gallery_id || ! self::can_move( $gallery_id, $user ) ) {
				continue;
			}
			$targets[] = array(
				'id'    => $gallery_id,
				'title' => Galleries_Section::title( $gallery_id ),
			);
		}
		usort(
			$targets,
			static function ( $a, $b ) {
				return strnatcasecmp( $a['title'], $b['title'] );
			}
		);
		return $targets;
	}

	/**
	 * @param int             $source_id Source gallery.
	 * @param int             $target_id Target gallery.
	 * @param \WP_User|object $user      Current user.
	 * @return \WP_Error|null Why these two galleries cannot be source and target, or null.
	 */
	private static function galleries_refusal( $source_id, $target_id, $user ) {
		foreach ( array( $source_id, $target_id ) as $gallery_id ) {
			$refusal = self::refusal( $gallery_id, $user );
			if ( null !== $refusal ) {
				return $refusal;
			}
		}
		if ( $source_id === $target_id ) {
			return new \WP_Error(
				'modula_items_move_same',
				__( 'Choose another gallery to move the items to.', 'modula-best-grid-gallery' ),
				array( 'status' => 400 )
			);
		}
		return null;
	}

	/**
	 * The items asked for, validated: 1 to LIMIT, each a place (an integer
	 * from 0) and an id, no place twice.
	 *
	 * @param mixed $items Request items.
	 * @return array<int, array{position: int, id: string}>|\WP_Error In the order sent.
	 */
	private static function picked_items( $items ) {
		if ( is_array( $items ) && count( $items ) > self::LIMIT ) {
			return new \WP_Error(
				'modula_items_move_too_many',
				/* translators: %s: most items one move or removal takes. */
				sprintf( __( 'Choose at most %s items at a time.', 'modula-best-grid-gallery' ), number_format_i18n( self::LIMIT ) ),
				array( 'status' => 400 )
			);
		}
		$invalid = new \WP_Error(
			'modula_items_move_invalid',
			__( 'Choose the items first.', 'modula-best-grid-gallery' ),
			array( 'status' => 400 )
		);
		if ( ! is_array( $items ) || array() === $items ) {
			return $invalid;
		}

		$picked = array();
		foreach ( $items as $item ) {
			$position = is_array( $item ) && isset( $item['position'] ) ? $item['position'] : null;
			$id       = is_array( $item ) && isset( $item['id'] ) && is_scalar( $item['id'] ) ? (string) $item['id'] : '';
			$is_place = is_int( $position ) || ( is_string( $position ) && ctype_digit( $position ) );
			if ( ! $is_place || '' === $id || isset( $picked[ (int) $position ] ) ) {
				return $invalid;
			}
			$picked[ (int) $position ] = array(
				'position' => (int) $position,
				'id'       => $id,
			);
		}
		return array_values( $picked );
	}

	/**
	 * Where each picked item is among the source's stored rows. The pane lists
	 * those same rows (Listing_Gallery_Items::catalog(), ticket 27), numbering
	 * the ones with an id, so a pane position is the n-th stored row with an id.
	 *
	 * @param array                                        $source_rows Stored rows of the source (Galleries_Section::stored_rows()).
	 * @param array<int, array{position: int, id: string}> $picked      Validated items.
	 * @return int[]|\WP_Error Stored row indexes, in the order sent; 409 when an item is no longer where the pane showed it.
	 */
	private static function stored_indexes( array $source_rows, array $picked ) {
		$item_rows = array_keys( array_filter( $source_rows, array( Listing_Gallery_Items::class, 'is_item' ) ) );
		$indexes   = array();
		foreach ( $picked as $item ) {
			$index = isset( $item_rows[ $item['position'] ] ) ? $item_rows[ $item['position'] ] : null;
			if ( null === $index || (string) $source_rows[ $index ]['id'] !== $item['id'] ) {
				return new \WP_Error(
					'modula_items_move_changed',
					__( 'This gallery changed since it was shown. Reload the page and try again.', 'modula-best-grid-gallery' ),
					array( 'status' => 409 )
				);
			}
			$indexes[] = $index;
		}
		return $indexes;
	}

	/**
	 * @param array $source_rows Stored source rows.
	 * @param int[] $indexes     Picked rows, in the order sent.
	 * @param array $target_rows Stored target rows.
	 * @return int[] The picked rows that move: not already in the target, not carried twice.
	 */
	private static function leaving_indexes( array $source_rows, array $indexes, array $target_rows ) {
		$held = array();
		foreach ( $target_rows as $row ) {
			if ( is_array( $row ) && isset( $row['id'] ) ) {
				$held[ (string) $row['id'] ] = true;
			}
		}
		$leaving = array();
		foreach ( $indexes as $index ) {
			$id = (string) $source_rows[ $index ]['id'];
			if ( isset( $held[ $id ] ) ) {
				continue;
			}
			$held[ $id ] = true;
			$leaving[]   = $index;
		}
		return $leaving;
	}

	/**
	 * Write the target (the items added at its end), then the source (the
	 * items taken out). A failed source write puts the target back.
	 *
	 * @param int             $source_id   Source gallery.
	 * @param array           $source_rows Its stored rows.
	 * @param int             $target_id   Target gallery.
	 * @param array           $target_rows Its stored rows.
	 * @param int[]           $leaving     Source row indexes that move, in order.
	 * @param \WP_User|object $user        Current user.
	 * @return array|\WP_Error `{ source_id, source_undo, target_id, target_undo }` (an undo is a token or null).
	 */
	private static function write_both( $source_id, array $source_rows, $target_id, array $target_rows, array $leaving, $user ) {
		$moving       = array();
		$source_after = $source_rows;
		foreach ( $leaving as $index ) {
			$moving[] = $source_rows[ $index ];
			unset( $source_after[ $index ] );
		}
		$target_after = array_merge( $target_rows, $moving );

		$target_undo = Gallery_Changes::write( $target_id, $target_rows, $target_after, $user, 'move' );
		if ( is_wp_error( $target_undo ) ) {
			return $target_undo;
		}
		$source_undo = Gallery_Changes::write( $source_id, $source_rows, array_values( $source_after ), $user, 'move' );
		if ( is_wp_error( $source_undo ) ) {
			return self::put_target_back( $source_id, $target_id, $target_after, $target_rows, $source_undo, $user );
		}
		return array(
			'source_id'   => $source_id,
			'source_undo' => $source_undo,
			'target_id'   => $target_id,
			'target_undo' => $target_undo,
		);
	}

	/**
	 * After the source could not be written: the target's rows as they were.
	 *
	 * @param int             $source_id    Source gallery.
	 * @param int             $target_id    Target gallery.
	 * @param array           $target_after The target's rows now.
	 * @param array           $target_rows  Its rows before the move.
	 * @param \WP_Error       $failure      Why the source write failed.
	 * @param \WP_User|object $user         Current user.
	 * @return \WP_Error The source write's error when the target is back (nothing changed), else a partial result.
	 */
	private static function put_target_back( $source_id, $target_id, array $target_after, array $target_rows, $failure, $user ) {
		$restored = Gallery_Changes::write( $target_id, $target_after, $target_rows, $user, 'move' );
		if ( ! is_wp_error( $restored ) ) {
			return $failure;
		}
		return new \WP_Error(
			'modula_items_move_partial',
			sprintf(
				/* translators: 1: the gallery the items were moved to, 2: the gallery they came from. */
				__( 'The items were added to “%1$s” but could not be taken out of “%2$s”. Nothing was lost: remove them from “%2$s” in its editor.', 'modula-best-grid-gallery' ),
				Galleries_Section::title( $target_id ),
				Galleries_Section::title( $source_id )
			),
			array( 'status' => 500 )
		);
	}

	/** What a move's Undo record holds (write_both()'s answer and the count). */
	const MOVE_KEYS = array( 'source_id', 'source_undo', 'target_id', 'target_undo', 'count' );

	/** What a removal's Undo record holds. */
	const REMOVAL_KEYS = array( 'gallery_id', 'gallery_undo', 'count' );

	/**
	 * Keep a move's or a removal's Undo record (the galleries' own Undo
	 * tokens) under one token, server side, for this user only. A record's
	 * keys say what it is, so a removal's token never undoes a move.
	 *
	 * @param array           $record MOVE_KEYS or REMOVAL_KEYS.
	 * @param \WP_User|object $user   Current user.
	 * @return string|null The Undo token, or null when it could not be stored.
	 */
	private static function remember( array $record, $user ) {
		$token  = wp_generate_uuid4();
		$stored = set_transient( self::undo_key( $token, $user ), $record, Gallery_Changes::UNDO_SECONDS );
		return $stored ? $token : null;
	}

	/**
	 * @param mixed           $token Token from the browser.
	 * @param \WP_User|object $user  Current user.
	 * @param string[]        $keys  MOVE_KEYS or REMOVAL_KEYS: the kind of record asked for.
	 * @return array|null The record of that kind remembered for this token and user, or null.
	 */
	private static function remembered( $token, $user, array $keys ) {
		if ( ! is_string( $token ) || ! wp_is_uuid( $token, 4 ) ) {
			return null;
		}
		$record = get_transient( self::undo_key( $token, $user ) );
		return is_array( $record ) && self::has_exactly_keys( $record, $keys ) ? $record : null;
	}

	/**
	 * Whether a record holds these keys and no others, in any order.
	 *
	 * @param array    $record Remembered record.
	 * @param string[] $keys   MOVE_KEYS or REMOVAL_KEYS.
	 * @return bool
	 */
	private static function has_exactly_keys( array $record, array $keys ) {
		$record_keys = array_keys( $record );
		sort( $record_keys );
		sort( $keys );
		return $record_keys === $keys;
	}

	/**
	 * @param array           $record The remembered move.
	 * @param \WP_User|object $user   Current user.
	 * @return \WP_Error|null Why either gallery cannot be put back now, or null.
	 */
	private static function undo_refusal( array $record, $user ) {
		foreach ( array( 'source', 'target' ) as $side ) {
			$gallery_id = (int) $record[ "{$side}_id" ];
			$refusal    = self::refusal( $gallery_id, $user );
			if ( null === $refusal ) {
				$refusal = Gallery_Changes::undo_refusal( $gallery_id, $record[ "{$side}_undo" ], $user );
			}
			if ( null !== $refusal ) {
				return $refusal;
			}
		}
		return null;
	}

	/**
	 * @param string          $token Undo token.
	 * @param \WP_User|object $user  Current user.
	 * @return string Transient name (a token works only for the user it was given to).
	 */
	private static function undo_key( $token, $user ) {
		return 'modula_item_move_undo_' . (int) $user->ID . '_' . $token;
	}
}
