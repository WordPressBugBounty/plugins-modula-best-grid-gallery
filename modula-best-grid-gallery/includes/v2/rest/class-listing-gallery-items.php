<?php
/**
 * Content page: what a gallery holds, read the one way its listing row reads
 * it (the row's cover, its count line and its preview) and the gallery's
 * photos pane lists it.
 *
 * @package Modula
 */

namespace Modula\V2\Rest;

use Modula\V2\Beta_Settings;
use Modula\V2\Meta_Sync;
use Modula\V2\Shortcode\Gallery_Pipeline;

defined( 'ABSPATH' ) || exit;

/**
 * A gallery's catalog, its counts, and its items a page at a time.
 */
final class Listing_Gallery_Items {

	/** What an item is, by the row count it adds to (Listing_Gallery_Item_Counts::row_count_key()). */
	const KINDS = array(
		'images'     => 'image',
		'videos'     => 'video',
		'blocks'     => 'block',
		'shortcodes' => 'shortcode',
	);

	/**
	 * The gallery's stored items, read as its visitors get them
	 * (Shortcode::get_gallery_images()): a Beta gallery's v2 catalog, every
	 * kind in its stored order, or its `modula-images` while it has no v2 rows
	 * yet (with any v2-only blocks merged back); a classic gallery's
	 * `modula-images`. The editor's save keeps only photos and videos in
	 * `modula-images`, so for a Beta gallery that list leaves out its content
	 * blocks and shortcodes (content-folders ticket 27).
	 *
	 * What a move or a removal from the pane takes out
	 * (Galleries_Section::stored_rows()), so for a gallery that is not bound
	 * a pane position is an item's place among all stored items; the Content
	 * page reads shown(), which is this list for such a gallery. Reads only
	 * the gallery's own post and meta, which the listing primes.
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return array<int, array<string, mixed>>
	 */
	public static function catalog( $gallery_id ) {
		if ( ! Beta_Settings::is_beta_gallery( $gallery_id ) ) {
			$rows = get_post_meta( $gallery_id, 'modula-images', true );
			return is_array( $rows ) ? $rows : array();
		}

		$rows = Meta_Sync::get_images_v2( $gallery_id );
		if ( empty( $rows ) || ! is_array( $rows ) ) {
			$rows = Meta_Sync::get_gallery_images_with_embedded_fallback( $gallery_id );
		}
		return is_array( $rows ) ? $rows : array();
	}

	/**
	 * The galleries the work with_batch() runs reads, or null outside it.
	 *
	 * @var int[]|null
	 */
	private static $batch = null;

	/**
	 * What shown() gave the galleries read inside with_batch(), dropped when
	 * the work ends: a listing row reads its gallery for the count, the
	 * thumbnails, the cover and the miniature, and asks for its rows once.
	 *
	 * @var array<int, array<int, array<string, mixed>>>
	 */
	private static $shown = array();

	/**
	 * What the Content page shows of a gallery: the one rule for the row's
	 * count line, cover, thumbnails, preview and miniature, and the photos
	 * pane and its search. catalog() as Gallery_Pipeline::item_rows() gives
	 * it to the `listing` reader, which sends no remote request: a gallery
	 * that follows a media folder shows the folder's files as they are now
	 * (Pro's bound gallery), one bound to a remote prefix keeps its stored
	 * rows here, as in the Media Library's Galleries section. Writes nothing.
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return array<int, array<string, mixed>>
	 */
	public static function shown( $gallery_id ) {
		$gallery_id = (int) $gallery_id;
		if ( null === self::$batch ) {
			return self::read_shown( $gallery_id, array( 'reader' => 'listing' ) );
		}
		if ( ! isset( self::$shown[ $gallery_id ] ) ) {
			self::$shown[ $gallery_id ] = self::read_shown(
				$gallery_id,
				array(
					'reader'      => 'listing',
					'gallery_ids' => self::$batch,
				)
			);
		}
		return self::$shown[ $gallery_id ];
	}

	/**
	 * @param int                  $gallery_id Gallery ID.
	 * @param array<string, mixed> $context    The `listing` reader's context.
	 * @return array<int, array<string, mixed>>
	 */
	private static function read_shown( $gallery_id, array $context ) {
		return Gallery_Pipeline::item_rows( self::catalog( $gallery_id ), $gallery_id, $context );
	}

	/**
	 * Runs work that reads what several galleries show. The rows hook is told
	 * the batch (`gallery_ids`), so it can read their sources once (a bound
	 * gallery's folder members) instead of on every read of every gallery,
	 * and each gallery's rows are asked for once. What was read is dropped
	 * when the work ends, also on failure, so a later read in the same
	 * process sees the galleries as they are then; work run inside other such
	 * work gets back the outer batch after it.
	 *
	 * @param int[]    $gallery_ids Galleries the work reads (callers bound the list).
	 * @param callable $work        The work; its return value is returned.
	 * @return mixed
	 */
	public static function with_batch( array $gallery_ids, callable $work ) {
		$outer_batch = self::$batch;
		$outer_shown = self::$shown;
		self::$batch = array_values( array_map( 'intval', $gallery_ids ) );
		try {
			return $work();
		} finally {
			self::$batch = $outer_batch;
			self::$shown = $outer_shown;
		}
	}

	/**
	 * The gallery's items by kind, as its row's count line says them.
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return array{images: int, videos: int, blocks: int, shortcodes: int, galleries: int, total: int}
	 */
	public static function counts( $gallery_id ) {
		return Listing_Gallery_Item_Counts::count_rows( self::shown( $gallery_id ) );
	}

	/** Galleries total() hands the rows hook as one batch. */
	const TOTAL_GALLERIES_A_READ = 50;

	/**
	 * What these galleries show, together, as their rows count it (the sum
	 * of counts()' totals), for the header totals over every gallery on the
	 * site. The rows come from Gallery_Pipeline::item_rows(), reader `count`,
	 * TOTAL_GALLERIES_A_READ galleries a batch: a hook may answer light rows
	 * that count the same (Pro's bound gallery counts a folder's images from
	 * their type alone).
	 *
	 * @param int[] $gallery_ids Gallery IDs, any number; their posts and meta read already.
	 * @return int
	 */
	public static function total( array $gallery_ids ) {
		$total = 0;
		foreach ( array_chunk( array_map( 'intval', $gallery_ids ), self::TOTAL_GALLERIES_A_READ ) as $batch ) {
			$total += self::batch_total( $batch );
		}
		return $total;
	}

	/**
	 * @param int[] $gallery_ids One batch of total()'s galleries.
	 * @return int What they show, together.
	 */
	private static function batch_total( array $gallery_ids ) {
		$context = array(
			'reader'      => 'count',
			'gallery_ids' => $gallery_ids,
		);
		$total   = 0;
		foreach ( $gallery_ids as $gallery_id ) {
			$rows   = Gallery_Pipeline::item_rows( self::catalog( $gallery_id ), $gallery_id, $context );
			$total += Listing_Gallery_Item_Counts::count_rows( $rows )['total'];
		}
		return $total;
	}

	/**
	 * The gallery's items as the photos pane numbers them: an item's
	 * `position` is its key here. Positions count items only, whatever keys
	 * the catalog has.
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return array<int, array<string, mixed>> Shown items, keyed from 0.
	 */
	public static function items( $gallery_id ) {
		return array_values( array_filter( self::shown( $gallery_id ), array( self::class, 'is_item' ) ) );
	}

	/** Image size of a photos pane tile (about 200px square): `thumbnail` (150px) would blur. */
	const TILE_IMAGE_SIZE = 'medium';

	/**
	 * A catalog row's thumbnail: its attachment's image at that size, or a
	 * video's own thumbnail.
	 *
	 * @param array<string, mixed> $row  Catalog row with an `id`.
	 * @param string               $size Attachment image size; the row's cover and preview use `thumbnail`.
	 * @return string URL, or '' when the row has none (a content block, a shortcode, a missing file).
	 */
	public static function thumbnail_url( array $row, $size = 'thumbnail' ) {
		if ( is_numeric( $row['id'] ) ) {
			$src = wp_get_attachment_image_src( (int) $row['id'], $size );
			return $src && ! empty( $src[0] ) ? (string) $src[0] : '';
		}
		return ! empty( $row['video_thumbnail'] ) && is_string( $row['video_thumbnail'] ) ? $row['video_thumbnail'] : '';
	}

	/**
	 * One page of the gallery's items in the gallery's order, optionally only
	 * those whose name or file name holds the search text. Thumbnails and
	 * names are read for the page only; a search reads the names of the
	 * gallery's files once (one query for their posts and meta).
	 *
	 * @param int    $gallery_id Gallery ID.
	 * @param int    $page       Page, from 1.
	 * @param int    $per_page   Items a page (the caller bounds it).
	 * @param string $search     Text to find; '' for every item.
	 * @return array{items: array<int, array{position: int, id: string, kind: string, name: string, thumbnailUrl: string, unavailable?: bool}>, total: int}
	 *         `position` is the item's place in the whole gallery, from 0.
	 */
	public static function page( $gallery_id, $page, $per_page, $search = '' ) {
		$rows = self::items( $gallery_id );
		if ( '' !== $search ) {
			self::prime_files( $rows );
			$rows = array_filter(
				$rows,
				static function ( $row ) use ( $search ) {
					return self::matches( $row, $search );
				}
			);
		}

		$shown = array_slice( $rows, ( max( 1, (int) $page ) - 1 ) * $per_page, $per_page, true );
		self::prime_files( $shown );
		$items = array();
		foreach ( $shown as $position => $row ) {
			$items[] = self::tile( $row, (int) $position );
		}
		return array(
			'items' => $items,
			'total' => count( $rows ),
		);
	}

	/** Characters of a content block's or a shortcode's text a tile carries at most. */
	const TEXT_LENGTH = 140;

	/**
	 * What a tile shows of an item. A content block is painted as the row's
	 * layout miniature paints it (its colour over its background image) and
	 * carries a snippet of its text; a shortcode carries its text, never its
	 * rendering. Photos and videos carry no `fill` or `text`. A photo says
	 * whether it is `unavailable`: its attachment gives no image (deleted, or
	 * no file URL).
	 *
	 * @param array<string, mixed> $row      Catalog item.
	 * @param int                  $position Its place in the whole gallery, from 0.
	 * @return array{position: int, id: string, kind: string, name: string, thumbnailUrl: string, unavailable?: bool, fill?: string, text?: string}
	 */
	private static function tile( array $row, $position ) {
		$kind = self::kind( $row );
		$tile = array(
			'position' => $position,
			// With the position, what a move names the item by (Gallery_Item_Move).
			'id'       => (string) $row['id'],
			'kind'     => $kind,
			'name'     => self::name( $row ),
		);
		if ( 'block' !== $kind && 'shortcode' !== $kind ) {
			$tile['thumbnailUrl'] = self::thumbnail_url( $row, self::TILE_IMAGE_SIZE );
			if ( 'image' === $kind ) {
				// An image row whose attachment gives no image (deleted, no file URL) shows as unavailable.
				$tile['unavailable'] = '' === $tile['thumbnailUrl'];
			}
			return $tile;
		}

		list( $fill, $image ) = Listing_Gallery_Miniature::block_paint( $row, self::TILE_IMAGE_SIZE );
		$tile['thumbnailUrl'] = $image;
		$tile['fill']         = $fill;
		$tile['text']         = self::text( $row );
		return $tile;
	}

	/** Catalog fields that hold an item's text, by kind, in the order a tile prefers them. */
	const TEXT_FIELDS = array(
		'image'     => array(),
		'video'     => array(),
		'block'     => array( 'blockBodyHtml', 'description' ),
		'shortcode' => array( 'shortcodeRaw' ),
	);

	/**
	 * What a tile shows of an item's text: a content block's body, else its
	 * description; a shortcode's shortcode.
	 *
	 * @param array<string, mixed> $row Content block or shortcode item.
	 * @return string Plain text, at most TEXT_LENGTH characters and an ellipsis; '' for none.
	 */
	private static function text( array $row ) {
		$texts = self::texts( $row );
		return array() === $texts ? '' : self::snippet( $texts[0] );
	}

	/**
	 * Every text the item holds, whole, as a reader sees it: what "Find a
	 * photo…" searches, and the first of which a tile shows.
	 *
	 * @param array<string, mixed> $row Catalog item.
	 * @return string[] Non-empty plain texts in TEXT_FIELDS order; none for a photo or a video.
	 */
	private static function texts( array $row ) {
		$texts = array();
		foreach ( self::TEXT_FIELDS[ self::kind( $row ) ] as $key ) {
			$text = isset( $row[ $key ] ) && is_string( $row[ $key ] ) ? self::plain_text( $row[ $key ] ) : '';
			if ( '' !== $text ) {
				$texts[] = $text;
			}
		}
		return $texts;
	}

	/**
	 * Stored HTML as the text a reader sees: tags (and scripts) removed,
	 * entities decoded, white space collapsed. The page shows it as text,
	 * never as HTML.
	 *
	 * @param string $html Stored HTML or text.
	 * @return string
	 */
	private static function plain_text( $html ) {
		$text = html_entity_decode( wp_strip_all_tags( $html ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
		return trim( (string) preg_replace( '/[\s\p{Z}]+/u', ' ', $text ) );
	}

	/**
	 * Plain text cut to what a tile carries.
	 *
	 * @param string $text Plain text.
	 * @return string At most TEXT_LENGTH characters and an ellipsis.
	 */
	private static function snippet( $text ) {
		if ( mb_strlen( $text ) <= self::TEXT_LENGTH ) {
			return $text;
		}
		return rtrim( mb_substr( $text, 0, self::TEXT_LENGTH ) ) . '…';
	}

	/**
	 * Whether a catalog row is an item the listing row's count counts and the
	 * photos pane numbers (Gallery_Item_Move maps a pane position back to a
	 * stored row with it).
	 *
	 * @param mixed $row Catalog row.
	 * @return bool True when it has an `id`.
	 */
	public static function is_item( $row ) {
		return is_array( $row ) && isset( $row['id'] );
	}

	/**
	 * What an item is.
	 *
	 * @param array<string, mixed> $row Catalog item.
	 * @return string image, video, block or shortcode.
	 */
	private static function kind( array $row ) {
		return self::KINDS[ Listing_Gallery_Item_Counts::row_count_key( $row ) ];
	}

	/**
	 * What the tile is called: a photo's title, else its file name; a video's
	 * or a content block's title, else what it is; a shortcode (it has no title).
	 *
	 * @param array<string, mixed> $row Catalog item.
	 * @return string
	 */
	private static function name( array $row ) {
		$title = isset( $row['title'] ) && is_scalar( $row['title'] ) ? trim( (string) $row['title'] ) : '';
		switch ( self::kind( $row ) ) {
			case 'block':
				return '' === $title ? __( 'Content block', 'modula-best-grid-gallery' ) : $title;
			case 'shortcode':
				return __( 'Shortcode', 'modula-best-grid-gallery' );
			case 'video':
				return '' === $title ? __( 'Video', 'modula-best-grid-gallery' ) : $title;
		}
		$attachment = get_post( (int) $row['id'] );
		$title      = $attachment ? trim( (string) $attachment->post_title ) : '';
		if ( '' !== $title ) {
			return $title;
		}
		$file = self::file_name( $row );
		return '' === $file ? __( 'Photo', 'modula-best-grid-gallery' ) : $file;
	}

	/**
	 * A photo's file name, for its name and for "Find a photo…".
	 *
	 * @param array<string, mixed> $row Catalog item.
	 * @return string The name, or '' for anything but a photo with a file.
	 */
	private static function file_name( array $row ) {
		if ( 'image' !== self::kind( $row ) ) {
			return '';
		}
		$file = get_attached_file( (int) $row['id'] );
		return is_string( $file ) && '' !== $file ? wp_basename( $file ) : '';
	}

	/**
	 * Whether the item's name, file name or whole text holds the search
	 * text, in any case.
	 *
	 * @param array<string, mixed> $row    Catalog item.
	 * @param string               $search Text to find.
	 * @return bool
	 */
	private static function matches( array $row, $search ) {
		$haystacks = array_merge( array( self::name( $row ), self::file_name( $row ) ), self::texts( $row ) );
		foreach ( $haystacks as $haystack ) {
			if ( false !== stripos( $haystack, $search ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Reads the posts and meta of these items' files in one query, so their
	 * names and file names cost nothing more.
	 *
	 * @param array<int, array<string, mixed>> $rows Catalog items.
	 * @return void
	 */
	private static function prime_files( array $rows ) {
		$ids = array();
		foreach ( $rows as $row ) {
			if ( 'image' === self::kind( $row ) && is_numeric( $row['id'] ) ) {
				$ids[] = (int) $row['id'];
			}
		}
		if ( array() !== $ids ) {
			_prime_post_caches( array_values( array_unique( $ids ) ), false, true );
		}
	}
}
