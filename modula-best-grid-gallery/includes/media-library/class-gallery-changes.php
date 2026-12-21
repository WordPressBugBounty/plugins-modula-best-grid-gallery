<?php
/**
 * Adding files to and removing files from a Beta gallery in the Media Library.
 *
 * The Galleries host section's add, remove and undo callbacks
 * (wpchill-folders host slots, ADR 0060). Files never move and are never
 * deleted: only the gallery's rows change, through the Beta gallery write
 * path the editor's save uses (Meta_Sync::persist_merged_gallery_items()).
 *
 * @package Modula
 */

namespace Modula\Media_Library;

use Modula\V2\Gallery_Change_Policy;
use Modula\V2\Gallery_Post;
use Modula\V2\Meta_Sync;
use Modula\V2\Shortcode\Gallery_Pipeline;

defined( 'ABSPATH' ) || exit;

/**
 * Gallery file changes from the Media Library.
 */
final class Gallery_Changes {

	/** How long a change can be undone (HOUR_IN_SECONDS). */
	const UNDO_SECONDS = 3600;

	/**
	 * Add files at the end of a Beta gallery. Files already in it are skipped.
	 *
	 * @param string          $row_id     Gallery post ID as a string.
	 * @param int[]           $object_ids Attachment ids (the library sends 1–200, once each).
	 * @param \WP_User|object $user       Current user.
	 * @return array|\WP_Error `{ message, undo }`; message '' lets the library word it.
	 */
	public static function add( $row_id, array $object_ids, $user ) {
		return Gallery_Write_Lock::run(
			array( (int) $row_id ),
			static function () use ( $row_id, $object_ids, $user ) {
				return self::add_locked( $row_id, $object_ids, $user );
			}
		);
	}

	/**
	 * add(), while the gallery is locked.
	 *
	 * @param string          $row_id     Gallery post ID as a string.
	 * @param int[]           $object_ids Attachment ids.
	 * @param \WP_User|object $user       Current user.
	 * @return array|\WP_Error
	 */
	private static function add_locked( $row_id, array $object_ids, $user ) {
		$gallery_id = self::changeable_gallery_id( $row_id, $user );
		if ( is_wp_error( $gallery_id ) ) {
			return $gallery_id;
		}
		$refused = Gallery_Change_Policy::add_refusal( $gallery_id );
		if ( null !== $refused ) {
			return $refused;
		}
		$invalid = self::invalid_files( $object_ids, $user );
		if ( is_wp_error( $invalid ) ) {
			return $invalid;
		}

		$title   = Galleries_Section::title( $gallery_id );
		$new_ids = array_values( array_diff( array_map( 'intval', $object_ids ), Galleries_Section::file_ids( $gallery_id ) ) );
		if ( array() === $new_ids ) {
			return array(
				/* translators: %s: gallery title. */
				'message' => sprintf( __( 'Already in gallery “%s”.', 'modula-best-grid-gallery' ), $title ),
				'undo'    => null,
			);
		}

		$rows = self::current_rows( $gallery_id );
		$undo = self::write( $gallery_id, $rows, array_merge( $rows, self::new_rows( $gallery_id, $new_ids ) ), $user );
		if ( is_wp_error( $undo ) ) {
			return $undo;
		}

		$skipped = count( $object_ids ) - count( $new_ids );
		return array(
			'message' => $skipped > 0 ? self::added_with_skipped_message( count( $new_ids ), $skipped, $title ) : '',
			'undo'    => $undo,
		);
	}

	/**
	 * Remove files from a Beta gallery. The files stay in the Media Library and
	 * in their folders; what a gallery that follows a bind target keeps of a
	 * removal is its hook's (`modula_gallery_item_rows_written`, run by the
	 * write path, as in the editor).
	 *
	 * @param string          $row_id     Gallery post ID as a string.
	 * @param int[]           $object_ids Attachment ids (the library sends 1–200, once each).
	 * @param \WP_User|object $user       Current user.
	 * @return array|\WP_Error `{ message, undo }`; message '' lets the library word it.
	 */
	public static function remove( $row_id, array $object_ids, $user ) {
		return Gallery_Write_Lock::run(
			array( (int) $row_id ),
			static function () use ( $row_id, $object_ids, $user ) {
				return self::remove_locked( $row_id, $object_ids, $user );
			}
		);
	}

	/**
	 * remove(), while the gallery is locked.
	 *
	 * @param string          $row_id     Gallery post ID as a string.
	 * @param int[]           $object_ids Attachment ids.
	 * @param \WP_User|object $user       Current user.
	 * @return array|\WP_Error
	 */
	private static function remove_locked( $row_id, array $object_ids, $user ) {
		$gallery_id = self::changeable_gallery_id( $row_id, $user );
		if ( is_wp_error( $gallery_id ) ) {
			return $gallery_id;
		}
		$invalid = self::invalid_files( $object_ids, $user );
		if ( is_wp_error( $invalid ) ) {
			return $invalid;
		}

		$leaving = array_fill_keys( array_map( 'intval', $object_ids ), true );
		$rows    = self::current_rows( $gallery_id );
		$indexes = array_keys(
			array_filter(
				$rows,
				static function ( $row ) use ( $leaving ) {
					return isset( $leaving[ Galleries_Section::file_row_id( $row ) ] );
				}
			)
		);
		if ( array() === $indexes ) {
			return array(
				/* translators: %s: gallery title. */
				'message' => sprintf( __( 'Not in gallery “%s”.', 'modula-best-grid-gallery' ), Galleries_Section::title( $gallery_id ) ),
				'undo'    => null,
			);
		}

		$undo = self::remove_rows( $gallery_id, $rows, $indexes, $user );
		if ( is_wp_error( $undo ) ) {
			return $undo;
		}
		return array(
			'message' => '',
			'undo'    => $undo,
		);
	}

	/**
	 * Take rows out of a gallery by their place among its rows: the one
	 * remover behind the Media Library's "Remove from gallery" (files by
	 * attachment id, mapped to their places) and the Content page's photos
	 * pane (any item by its place, Gallery_Item_Move::remove()). The other
	 * rows keep their order and fields; no attachment is touched. Callers
	 * check the gallery and the user first and hold its Gallery_Write_Lock.
	 *
	 * @param int             $gallery_id Gallery post ID.
	 * @param array           $rows       The gallery's rows, as read under the lock (a list).
	 * @param int[]           $indexes    Places in `$rows` to take out (each must exist).
	 * @param \WP_User|object $user       Current user.
	 * @param string          $writer     Who writes (write()'s `$writer`).
	 * @return string|null|\WP_Error The Undo token (write()'s), or null when Undo cannot be offered.
	 */
	public static function remove_rows( $gallery_id, array $rows, array $indexes, $user, $writer = 'media_library' ) {
		$kept = $rows;
		foreach ( $indexes as $index ) {
			unset( $kept[ $index ] );
		}
		return self::write( $gallery_id, $rows, array_values( $kept ), $user, $writer );
	}

	/**
	 * Undo an add or a remove: the gallery's rows, and what a hook kept with
	 * them (`modula_gallery_item_rows_undo_state`), go back to what they were
	 * before it. Refused when the gallery changed
	 * since (by any writer), so Undo never overwrites a later change; undoing
	 * the newer changes first makes the older ones undoable again.
	 *
	 * @param string          $row_id Gallery post ID as a string.
	 * @param mixed           $token  The token add() or remove() returned, as the browser sent it back.
	 * @param \WP_User|object $user   Current user.
	 * @return array|\WP_Error `{ message }`; message '' lets the library word it.
	 */
	public static function undo( $row_id, $token, $user ) {
		return Gallery_Write_Lock::run(
			array( (int) $row_id ),
			static function () use ( $row_id, $token, $user ) {
				return self::undo_held( $row_id, $token, $user );
			}
		);
	}

	/**
	 * undo() for a caller that already holds the gallery's Gallery_Write_Lock
	 * (an item move's Undo, which holds both of its galleries).
	 *
	 * @param string          $row_id Gallery post ID as a string.
	 * @param mixed           $token  Undo token.
	 * @param \WP_User|object $user   Current user.
	 * @return array|\WP_Error
	 */
	public static function undo_held( $row_id, $token, $user ) {
		$gallery_id = self::changeable_gallery_id( $row_id, $user );
		if ( is_wp_error( $gallery_id ) ) {
			return $gallery_id;
		}
		$refusal = self::undo_refusal( $gallery_id, $token, $user );
		if ( null !== $refusal ) {
			return $refusal;
		}
		$before = self::remembered( $token, $gallery_id, $user );

		$written = Meta_Sync::persist_merged_gallery_items(
			$gallery_id,
			$before['rows'],
			false,
			array(
				'writer'         => 'undo',
				'known_item_ids' => null,
				'undo_state'     => $before['undo_state'],
			)
		);
		// A failed write that stored nothing keeps the token for a retry.
		if ( is_wp_error( $written ) && Gallery_Post::saved_state_marker( $gallery_id ) === $before['marker'] ) {
			return $written;
		}
		// The write path gave the returned tiles new Freeform places; put
		// back the ones they had (older Undo records carry none).
		$placements = isset( $before['placements'] ) && is_array( $before['placements'] ) ? $before['placements'] : array();
		$placed     = array() === $placements || ! is_wp_error( Meta_Sync::restore_freeform_placements( $gallery_id, $placements ) );
		// The rows are back either way, so the token is spent.
		delete_transient( self::undo_key( $token, $user ) );
		if ( is_wp_error( $written ) || ! $placed ) {
			return new \WP_Error(
				'modula_gallery_undo_partial',
				__( 'The gallery\'s files are back, but the folder files it hid or the Freeform places of its tiles could not all be put back as they were. Check the gallery in its editor.', 'modula-best-grid-gallery' ),
				array( 'status' => 500 )
			);
		}
		return array( 'message' => '' );
	}

	/**
	 * Why undo() would refuse this token now, without writing anything: so a
	 * change that spans two galleries can check both before undoing either.
	 *
	 * @param int             $gallery_id Gallery post ID.
	 * @param mixed           $token      The token write() returned, as the browser sent it back.
	 * @param \WP_User|object $user       Current user.
	 * @return \WP_Error|null The refusal (expired, or the gallery changed since), or null.
	 */
	public static function undo_refusal( $gallery_id, $token, $user ) {
		$before = self::remembered( $token, $gallery_id, $user );
		if ( null === $before ) {
			return new \WP_Error(
				'modula_gallery_undo_expired',
				__( 'This change can no longer be undone.', 'modula-best-grid-gallery' ),
				array( 'status' => 410 )
			);
		}
		if ( Gallery_Post::saved_state_marker( $gallery_id ) !== $before['marker'] ) {
			return new \WP_Error(
				'modula_gallery_changed',
				__( 'The gallery changed after this, so this change cannot be undone here. Change the gallery in its editor.', 'modula-best-grid-gallery' ),
				array( 'status' => 409 )
			);
		}
		return null;
	}

	/**
	 * The state remembered for this token, user and gallery.
	 *
	 * @param mixed           $token      Token from the browser.
	 * @param int             $gallery_id The gallery Undo was asked on.
	 * @param \WP_User|object $user       Current user.
	 * @return array|null `{ gallery_id, rows, undo_state, marker, placements? }`, or null when there is none.
	 *                    Records made before `undo_state` (they kept `exclusions`) read as none: they expire within the hour.
	 */
	private static function remembered( $token, $gallery_id, $user ) {
		if ( ! is_string( $token ) || ! wp_is_uuid( $token, 4 ) ) {
			return null;
		}
		$before = get_transient( self::undo_key( $token, $user ) );
		if ( ! is_array( $before ) || ! isset( $before['gallery_id'], $before['rows'], $before['undo_state'], $before['marker'] ) ) {
			return null;
		}
		return (int) $before['gallery_id'] === (int) $gallery_id ? $before : null;
	}

	/**
	 * The gallery a change targets: one the section lists for the user, and a
	 * Beta gallery (classic galleries are changed in their own editor).
	 *
	 * @param string          $row_id Gallery post ID as a string.
	 * @param \WP_User|object $user   Current user.
	 * @return int|\WP_Error Gallery post ID.
	 */
	private static function changeable_gallery_id( $row_id, $user ) {
		$gallery_id = Galleries_Section::listed_gallery_id( $row_id, $user );
		if ( 0 === $gallery_id ) {
			return new \WP_Error(
				'modula_gallery_forbidden',
				__( 'You cannot change this gallery.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}
		if ( ! Galleries_Section::removes_files( $gallery_id ) ) {
			return new \WP_Error(
				'modula_gallery_classic',
				__( 'Classic galleries are changed in their own editor.', 'modula-best-grid-gallery' ),
				array( 'status' => 409 )
			);
		}
		return $gallery_id;
	}

	/**
	 * Every file must be an image attachment the user can read.
	 *
	 * @param int[]           $object_ids Attachment ids.
	 * @param \WP_User|object $user       Current user.
	 * @return \WP_Error|null The refusal naming the files, or null when all are usable.
	 */
	private static function invalid_files( array $object_ids, $user ) {
		$invalid = array();
		foreach ( $object_ids as $object_id ) {
			$object_id = (int) $object_id;
			if ( ! wp_attachment_is_image( $object_id ) || ! user_can( $user, 'read_post', $object_id ) ) {
				$invalid[] = $object_id;
			}
		}
		if ( array() === $invalid ) {
			return null;
		}
		return new \WP_Error(
			'modula_gallery_invalid_files',
			__( 'Only images you can view can be added to or removed from a gallery.', 'modula-best-grid-gallery' ),
			array(
				'status' => 400,
				'ids'    => $invalid,
			)
		);
	}

	/**
	 * The gallery's rows as its editor saves them: the stored rows as a write
	 * reads them (Gallery_Pipeline::item_rows(), reader `save`), so a gallery
	 * that follows a bind target starts from its target's files.
	 *
	 * @param int $gallery_id Beta gallery post ID.
	 * @return array
	 */
	private static function current_rows( $gallery_id ) {
		return array_values( Gallery_Pipeline::item_rows( Galleries_Section::stored_rows( $gallery_id ), $gallery_id, array( 'reader' => 'save' ) ) );
	}

	/**
	 * The rows these files join the gallery with, from the shared row builder
	 * (as the editor's add and the abilities build them).
	 *
	 * @param int   $gallery_id Gallery post ID.
	 * @param int[] $object_ids Attachment ids.
	 * @return array[]
	 */
	private static function new_rows( $gallery_id, array $object_ids ) {
		if ( ! class_exists( 'Modula_Gallery_Upload', false ) ) {
			require_once MODULA_PATH . 'includes/admin/helpers/class-modula-gallery-upload.php';
		}
		$upload = \Modula_Gallery_Upload::get_instance();
		// Reading the layout without repairs keeps this a write of the rows only.
		$layout = $upload->get_stored_tile_layout( $gallery_id, false );
		$rows   = array();
		foreach ( $object_ids as $object_id ) {
			$rows[] = $upload->build_attachment_image_row_for_layout( $gallery_id, $object_id, $layout );
		}
		return $rows;
	}

	/**
	 * Store the gallery's new rows through the Beta write path and keep what
	 * Undo needs. The one writer of a gallery's rows outside its editor: the
	 * Media Library's add and remove and the Content page's item move and
	 * removal (Gallery_Item_Move) use it. Callers check the gallery and the user first,
	 * and hold the gallery's Gallery_Write_Lock from their read to this write.
	 *
	 * @param int             $gallery_id Gallery post ID.
	 * @param array           $before     The rows before the change.
	 * @param array           $after      The rows to store.
	 * @param \WP_User|object $user       Current user.
	 * @param string          $writer     Who writes, for `modula_gallery_item_rows_written`: `media_library`
	 *                                    (this section's add and remove) or `move` (the Content page).
	 * @return string|null|\WP_Error The Undo token, or null when Undo cannot be offered.
	 */
	public static function write( $gallery_id, array $before, array $after, $user, $writer = 'media_library' ) {
		$undo_state = self::undo_state( $gallery_id );
		$settings   = Meta_Sync::get_settings_v2( $gallery_id, false );
		$placements = isset( $settings['freeform']['placements'] ) && is_array( $settings['freeform']['placements'] ) ? $settings['freeform']['placements'] : array();
		$written    = Meta_Sync::persist_merged_gallery_items(
			$gallery_id,
			$after,
			false,
			array(
				'writer'         => $writer,
				'known_item_ids' => null,
			)
		);
		if ( is_wp_error( $written ) ) {
			return $written;
		}
		return self::remember( $gallery_id, $before, $undo_state, $user, $placements );
	}

	/**
	 * What a hook keeps of the gallery before a change, for its Undo
	 * (`modula_gallery_item_rows_undo_state`): Pro's bound gallery keeps its
	 * exclusions there. Read before the change is stored.
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return array The state; empty when nothing is kept, or when a hook answers with something that is not an array.
	 */
	private static function undo_state( $gallery_id ) {
		$state = apply_filters( 'modula_gallery_item_rows_undo_state', array(), (int) $gallery_id );
		return is_array( $state ) ? $state : array();
	}

	/**
	 * Keep the gallery's state before a change for Undo, server side, for this
	 * user only. The browser holds just the token.
	 *
	 * @param int             $gallery_id Gallery post ID.
	 * @param array           $rows       Rows before the change.
	 * @param array           $undo_state What a hook kept before the change (undo_state()).
	 * @param \WP_User|object $user       Current user.
	 * @param array           $placements Freeform placements before the change (the write path drops a leaving tile's).
	 * @return string|null The Undo token, or null when the state could not be stored (a token
	 *                     that cannot work is not handed out).
	 */
	private static function remember( $gallery_id, array $rows, array $undo_state, $user, array $placements ) {
		$token  = wp_generate_uuid4();
		$stored = set_transient(
			self::undo_key( $token, $user ),
			array(
				'gallery_id' => (int) $gallery_id,
				'rows'       => $rows,
				'undo_state' => $undo_state,
				'placements' => $placements,
				'marker'     => Gallery_Post::saved_state_marker( $gallery_id ),
			),
			self::UNDO_SECONDS
		);
		return $stored ? $token : null;
	}

	/**
	 * @param string          $token Undo token.
	 * @param \WP_User|object $user  Current user.
	 * @return string Transient name (a token works only for the user it was given to).
	 */
	private static function undo_key( $token, $user ) {
		return 'modula_ml_gallery_undo_' . (int) $user->ID . '_' . $token;
	}

	/**
	 * @param int    $added   Files added.
	 * @param int    $skipped Files already in the gallery.
	 * @param string $title   Gallery title.
	 * @return string
	 */
	private static function added_with_skipped_message( $added, $skipped, $title ) {
		return sprintf(
			/* translators: 1: number of files added, 2: gallery title. */
			_n( '%1$s file added to “%2$s”.', '%1$s files added to “%2$s”.', $added, 'modula-best-grid-gallery' ),
			number_format_i18n( $added ),
			$title
		) . ' ' . sprintf(
			/* translators: %s: number of files that were already in the gallery. */
			_n( '%s was already in it.', '%s were already in it.', $skipped, 'modula-best-grid-gallery' ),
			number_format_i18n( $skipped )
		);
	}
}
