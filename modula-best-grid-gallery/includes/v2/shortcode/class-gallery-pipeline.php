<?php
/**
 * The server-side gallery pipeline points Pro hooks into (ADR 0062 part 4).
 *
 * `modula_gallery_catalog( $catalog, $request )` runs at the catalog step of
 * the visitor payload (`Shortcode::build_gallery_data()`), between reading the
 * rows and building the items, for the first page of every route that builds
 * a payload (shortcode, block, REST bootstrap, editor preview):
 *
 * - `$catalog` is `{ rows, total, payload }`: the whole catalog, the size of
 *   the whole catalog, and payload keys to add. A hook narrows or slices
 *   `rows` and may add `filtering`, `pagination` or `catalogApi` to
 *   `payload`, which replace Lite's keys of the same name (Lite's type and
 *   editor rules still turn the filter bar and the pages off where a type
 *   has none, and in the editor preview).
 * - `$request` is `{ galleryId, settings, activeFilters, page, context,
 *   shortcodeAtts }`: `activeFilters` is empty on the first page;
 *   `shortcodeAtts` are the embed's attributes as given (Pro's filters read
 *   `default_active_filter`), empty outside a shortcode.
 *
 * Lite's default is the whole catalog and no payload keys: Lite builds the
 * items of every row the hook answers and slices nothing. Paging is Pro's
 * (paid-code-to-pro 37), with the route that serves later pages.
 *
 * `modula_gallery_item_rows( $stored_rows, $gallery_id, $context )` runs
 * wherever a gallery's rows are read (item_rows(), used_attachment_ids()),
 * and `modula_gallery_item_rows_written( true, $gallery_id, $before_rows,
 * $after_rows, $context )` after they are stored (rows_written()). Nothing
 * hooked is an ordinary gallery: its stored rows, and nothing more to write.
 *
 * @package Modula
 */

namespace Modula\V2\Shortcode;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Gallery_Pipeline {

	/** Payload keys a catalog hook may add. */
	private const CATALOG_PAYLOAD_KEYS = array( 'filtering', 'pagination', 'catalogApi' );

	/**
	 * The catalog step.
	 *
	 * @param array<int, mixed>    $rows    The whole catalog.
	 * @param array<string, mixed> $request `{ galleryId, settings, activeFilters, page, context, shortcodeAtts }`.
	 * @return array{rows: array<int, mixed>, total: int, payload: array<string, mixed>} The catalog; the whole one when a hook answers out of shape.
	 */
	public static function catalog( array $rows, array $request ): array {
		$whole  = array(
			'rows'    => array_values( $rows ),
			'total'   => count( $rows ),
			'payload' => array(),
		);
		$answer = apply_filters( 'modula_gallery_catalog', $whole, $request );
		if ( ! self::is_catalog( $answer ) ) {
			return $whole;
		}
		return array(
			'rows'    => array_values( $answer['rows'] ),
			'total'   => $whole['total'],
			'payload' => array_intersect_key( $answer['payload'], array_flip( self::CATALOG_PAYLOAD_KEYS ) ),
		);
	}

	/**
	 * A gallery's item rows as its readers see them: the one place
	 * `modula_gallery_item_rows( $stored_rows, $gallery_id, $context )` runs.
	 *
	 * Lite's default is the stored rows. Pro's bound gallery derives the rows
	 * of a gallery that follows a folder here; without it a bound gallery shows
	 * its last stored list, and Lite reads no folder and lists no bucket.
	 *
	 * `$context` (the hook gets it as given):
	 * - `reader` (required): `shortcode`, `canonical`, `settings` and `upload`
	 *   may derive in full; `save` is the catalog a write starts from;
	 *   `media_library` and `listing` send no remote request; `count` rows are
	 *   only counted by kind (a hook may answer light rows that count the
	 *   same); `usage` asks which of `attachment_ids` the gallery uses
	 *   (used_attachment_ids()).
	 * - `gallery_ids` (optional, int[]): the batch the reader goes through, so
	 *   a hook can read their sources once for the request.
	 * - `attachment_ids` (int[], the `usage` reader's candidates).
	 *
	 * @param mixed                $stored_rows The gallery's stored rows (`modula-images` or its v2 envelope's list).
	 * @param int                  $gallery_id  Gallery post ID.
	 * @param array<string, mixed> $context     `{ reader, gallery_ids?, attachment_ids? }`.
	 * @return array<int, mixed> The rows; the stored ones when a hook answers with something that is not a list.
	 */
	public static function item_rows( $stored_rows, $gallery_id, array $context ): array {
		$stored = is_array( $stored_rows ) ? $stored_rows : array();
		$answer = apply_filters( 'modula_gallery_item_rows', $stored, (int) $gallery_id, $context );
		return is_array( $answer ) ? $answer : $stored;
	}

	/** Row fields that name an attachment the gallery uses: its file, a block's background, a before/after image. */
	private const USED_ATTACHMENT_FIELDS = array( 'id', 'blockBackgroundImageId', 'afterAttachmentId' );

	/**
	 * Which of these files a gallery uses: the rule of the media deletion
	 * guard and the Media Library's "In N galleries". A candidate is used
	 * when a row item_rows() gives the `usage` reader names it in
	 * USED_ATTACHMENT_FIELDS. Without a hook those are the stored rows.
	 *
	 * @param mixed $stored_rows    The gallery's stored rows.
	 * @param int   $gallery_id     Gallery post ID.
	 * @param int[] $attachment_ids Candidate attachment ids (callers bound the list).
	 * @param int[] $gallery_ids    The galleries this pass reads, when it reads several.
	 * @return int[] The candidates the gallery uses, in the given order.
	 */
	public static function used_attachment_ids( $stored_rows, $gallery_id, array $attachment_ids, array $gallery_ids = array() ): array {
		$context = array(
			'reader'         => 'usage',
			'attachment_ids' => $attachment_ids,
		);
		if ( array() !== $gallery_ids ) {
			$context['gallery_ids'] = $gallery_ids;
		}

		$named = self::named_attachment_ids( self::item_rows( $stored_rows, $gallery_id, $context ) );
		$used  = array();
		foreach ( $attachment_ids as $attachment_id ) {
			if ( isset( $named[ (int) $attachment_id ] ) ) {
				$used[] = (int) $attachment_id;
			}
		}
		return $used;
	}

	/**
	 * @param array<int, mixed> $rows Gallery rows.
	 * @return array<int, true> The attachment ids the rows name in USED_ATTACHMENT_FIELDS.
	 */
	private static function named_attachment_ids( array $rows ): array {
		$fields = array_flip( self::USED_ATTACHMENT_FIELDS );
		$ids    = array();
		foreach ( $rows as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$named = array_filter( array_intersect_key( $row, $fields ), 'is_numeric' );
			$ids  += array_fill_keys( array_map( 'intval', array_values( $named ) ), true );
		}
		return $ids;
	}

	/**
	 * After Lite stored a gallery's rows: the one place
	 * `modula_gallery_item_rows_written( true, $gallery_id, $before_rows, $after_rows, $context )`
	 * runs. Pro's bound gallery records here the files of its bind target a
	 * write left out, or, on an Undo, puts back what it kept in `undo_state`.
	 *
	 * Called once per persist path, after the rows are stored:
	 * Meta_Sync::persist_merged_gallery_items() (the editor, the Media
	 * Library, an item move, Undo) and the upload controller's single-item
	 * remove.
	 *
	 * @param int                  $gallery_id  Gallery post ID.
	 * @param array<int, mixed>    $before_rows item_rows() of the stored rows before the write, reader `save`.
	 * @param array<int, mixed>    $after_rows  The rows the writer stored.
	 * @param array<string, mixed> $context     `{ writer, known_item_ids, undo_state? }`: `writer` is `editor`, `upload`,
	 *                                          `media_library`, `move` or `undo`; `known_item_ids` the row ids the writer
	 *                                          knew, null for the whole catalog; `undo_state` what
	 *                                          `modula_gallery_item_rows_undo_state` kept, on Undo.
	 * @return true|\WP_Error A hook's WP_Error (the rows stay stored; the same write again completes it); any other answer is true.
	 */
	public static function rows_written( $gallery_id, array $before_rows, array $after_rows, array $context ) {
		$answer = apply_filters( 'modula_gallery_item_rows_written', true, (int) $gallery_id, $before_rows, $after_rows, $context );
		return $answer instanceof \WP_Error ? $answer : true;
	}

	/**
	 * The payload's `modules`: visitor runtime modules the gallery needs.
	 *
	 * @param mixed $raw What `modula_modern_shortcode_data` left.
	 * @return array<int, string> Unique, non-empty ids in their order.
	 */
	public static function module_ids( $raw ): array {
		if ( ! is_array( $raw ) ) {
			return array();
		}
		$ids = array_filter(
			$raw,
			static function ( $id ) {
				return is_string( $id ) && '' !== $id;
			}
		);
		return array_values( array_unique( $ids ) );
	}

	/**
	 * @param mixed $answer A hook's answer.
	 * @return bool Whether it is `{ rows: list, payload: array }`.
	 */
	private static function is_catalog( $answer ): bool {
		return is_array( $answer )
			&& isset( $answer['rows'], $answer['payload'] )
			&& is_array( $answer['rows'] )
			&& is_array( $answer['payload'] );
	}
}
