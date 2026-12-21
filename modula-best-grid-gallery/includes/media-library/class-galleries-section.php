<?php
/**
 * Galleries host section and gallery usage note in the Media Library.
 *
 * Modula's side of the wpchill-folders host slots (ADR 0060): the library
 * shows these rows and notes without knowing what a gallery is.
 *
 * @package Modula
 */

namespace Modula\Media_Library;

use Modula\V2\Beta_Settings;
use Modula\V2\Gallery_Change_Policy;
use Modula\V2\Images\Adapter;
use Modula\V2\Rest\Listing_Gallery_Item_Counts;
use Modula\V2\Rest\Listing_Gallery_Items;
use Modula\V2\Shortcode\Gallery_Pipeline;

defined( 'ABSPATH' ) || exit;

/**
 * Galleries section (view only) and the thumbnail note "In N galleries".
 */
final class Galleries_Section {

	/** Host section id; also the `section` of a host view `host:galleries:{id}`. */
	const ID = 'galleries';

	/**
	 * Filter of one gallery row, in the Media Library sidebar and in the
	 * Content page's folders sidebar. Pro adds the bound-gallery `mark` here.
	 */
	const ROW_FILTER = 'modula_media_library_gallery_row';

	/**
	 * Most galleries the sidebar lists: the most recently modified ones.
	 * The library does not page host rows, so the host bounds them; older
	 * galleries are reached through the section's search.
	 */
	const ROWS_LIMIT = 200;

	/** Most galleries one sidebar search returns, by title. */
	const SEARCH_LIMIT = 50;

	/** Gallery statuses the section lists (every status but trash and auto-draft). */
	const LISTED_STATUSES = array( 'publish', 'draft', 'private', 'pending', 'future' );

	/** Thumbnail host note id. */
	const USAGE_NOTE_ID = 'gallery-usage';

	/**
	 * Register the section and the usage note with wpchill-folders.
	 *
	 * Runs on `init` (labels are translated). Pro registers on `init` later
	 * than this, so its sections replace or follow Lite's.
	 *
	 * @return void
	 */
	public static function register() {
		if ( ! function_exists( 'wpchill_folders_register_host_section' ) || ! function_exists( 'wpchill_folders_register_host_note' ) ) {
			return;
		}

		wpchill_folders_register_host_section(
			array(
				'id'           => self::ID,
				'label'        => __( 'Galleries', 'modula-best-grid-gallery' ),
				'tag'          => 'Modula',
				'add_label'    => __( 'Add to gallery', 'modula-best-grid-gallery' ),
				'remove_label' => __( 'Remove from gallery', 'modula-best-grid-gallery' ),
				'search_label' => __( 'Search galleries', 'modula-best-grid-gallery' ),
				'rows'         => array( self::class, 'rows' ),
				'search'       => array( self::class, 'search' ),
				'row'          => array( self::class, 'row' ),
				'add'          => array( Gallery_Changes::class, 'add' ),
				'remove'       => array( Gallery_Changes::class, 'remove' ),
				'undo'         => array( Gallery_Changes::class, 'undo' ),
			)
		);
		wpchill_folders_register_host_note(
			array(
				'id'       => self::USAGE_NOTE_ID,
				'slot'     => 'thumbnail',
				'callback' => array( self::class, 'usage_notes' ),
			)
		);
	}

	/**
	 * Sidebar rows: the galleries the user can edit, by title, with their file count.
	 *
	 * @param \WP_User|object $user Current user.
	 * @return array[] `{ id, label, count, accepts }` rows.
	 */
	public static function rows( $user ) {
		return self::gallery_rows( self::editable_ids( $user ) );
	}

	/**
	 * Sidebar search: the galleries the user can edit whose title matches,
	 * among all of them (not only the listed page), one page by title.
	 *
	 * The library passes trimmed, non-empty text of at most 100 characters.
	 * WordPress matches each word; before WordPress 6.2 (no `search_columns`)
	 * it also matches the excerpt and content, which galleries leave empty.
	 *
	 * @param string          $search Search text.
	 * @param \WP_User|object $user   Current user.
	 * @return array[] `{ id, label, count, accepts }` rows, at most SEARCH_LIMIT.
	 */
	public static function search( $search, $user ) {
		return self::gallery_rows( self::editable_ids( $user, $search ) );
	}

	/**
	 * The galleries the section lists for the user, without reading their
	 * rows: the most recently modified ROWS_LIMIT, or the first SEARCH_LIMIT
	 * by title whose title matches the search. rows() and search() list
	 * these; the Content page's "Move to gallery" offers them.
	 *
	 * @param \WP_User|object $user   Current user.
	 * @param string          $search Search text; '' for the default list.
	 * @return int[] Gallery post IDs the user can edit, their posts and meta read.
	 */
	public static function editable_ids( $user, $search = '' ) {
		if ( '' === $search ) {
			return self::editable( self::gallery_page( $user, self::ROWS_LIMIT, 1 ), $user );
		}
		$ids = self::gallery_ids(
			$user,
			array(
				's'              => (string) $search,
				'search_columns' => array( 'post_title' ),
				'posts_per_page' => self::SEARCH_LIMIT,
				'orderby'        => 'title',
				'order'          => 'ASC',
			)
		);
		return self::editable( $ids, $user );
	}

	/**
	 * @param int[] $gallery_ids Galleries the user can edit.
	 * @return array[] Their sidebar rows, by title.
	 */
	private static function gallery_rows( array $gallery_ids ) {
		$files = self::file_ids_by_gallery( $gallery_ids );

		$rows = array();
		foreach ( $gallery_ids as $gallery_id ) {
			$policy = Gallery_Change_Policy::for_gallery( $gallery_id );
			$row    = array(
				'id'      => (string) $gallery_id,
				'label'   => self::title( $gallery_id ),
				'count'   => count( $files[ $gallery_id ] ),
				'accepts' => self::policy_accepts_files( $gallery_id, $policy ),
			);
			// Classic galleries also refuse; they leave the reason to the library's own words.
			if ( null !== $policy && '' !== $policy['refusal'] ) {
				$row['refusal'] = $policy['refusal'];
			}
			/**
			 * Filters one Galleries row of the Media Library sidebar, listed or found.
			 *
			 * Pro adds the bound-gallery `mark` here (`array( 'label' => …, 'icon' => 'link' )`).
			 * The gallery's meta is already cached.
			 *
			 * @param array $row        `{ id, label, count, accepts, refusal? }`, the library's host row shape.
			 * @param int   $gallery_id Gallery post ID the user can edit.
			 */
			$rows[] = apply_filters( self::ROW_FILTER, $row, $gallery_id );
		}

		usort(
			$rows,
			static function ( $a, $b ) {
				return strnatcasecmp( $a['label'], $b['label'] );
			}
		);
		return $rows;
	}

	/**
	 * The chosen gallery: header and its files in gallery order.
	 *
	 * The grid asks on every query of a `host:galleries:{id}` view, so this
	 * reads one gallery and nothing else.
	 *
	 * @param string          $row_id Gallery post ID as a string.
	 * @param \WP_User|object $user   Current user.
	 * @return array|null Selected row, or null when the user cannot open such a gallery.
	 */
	public static function row( $row_id, $user ) {
		$gallery_id = self::listed_gallery_id( $row_id, $user );
		if ( 0 === $gallery_id ) {
			return null;
		}

		return array(
			'kind'       => __( 'Gallery', 'modula-best-grid-gallery' ),
			'tone'       => 'solid',
			'title'      => self::title( $gallery_id ),
			'note'       => self::change_note( $gallery_id ),
			'link'       => self::edit_link( $gallery_id ),
			'object_ids' => self::file_ids( $gallery_id ),
			'removable'  => self::removes_files( $gallery_id ),
		);
	}

	/**
	 * Whether files can be added here: a Beta gallery whose change policy
	 * takes them (Gallery_Change_Policy; a gallery that follows a bind target
	 * takes its files from there). Classic galleries are changed in their own
	 * editor.
	 *
	 * @param int $gallery_id Gallery post ID the user can edit.
	 * @return bool
	 */
	public static function accepts_files( $gallery_id ) {
		return self::policy_accepts_files( $gallery_id, Gallery_Change_Policy::for_gallery( $gallery_id ) );
	}

	/**
	 * accepts_files() with the gallery's policy read already.
	 *
	 * @param int        $gallery_id Gallery post ID.
	 * @param array|null $policy     Gallery_Change_Policy::for_gallery().
	 * @return bool
	 */
	private static function policy_accepts_files( $gallery_id, $policy ) {
		return Beta_Settings::is_beta_gallery( $gallery_id ) && ( null === $policy || $policy['accepts_files'] );
	}

	/**
	 * Whether files can be removed here: any Beta gallery. Removing a file from
	 * a bound gallery is a bound-gallery exclusion.
	 *
	 * @param int $gallery_id Gallery post ID the user can edit.
	 * @return bool
	 */
	public static function removes_files( $gallery_id ) {
		return Beta_Settings::is_beta_gallery( $gallery_id );
	}

	/**
	 * @param int $gallery_id Gallery post ID.
	 * @return string The header line saying why files cannot be added, or ''.
	 */
	private static function change_note( $gallery_id ) {
		if ( ! Beta_Settings::is_beta_gallery( $gallery_id ) ) {
			return __( 'Classic gallery: change its files in its own editor.', 'modula-best-grid-gallery' );
		}
		$policy = Gallery_Change_Policy::for_gallery( $gallery_id );
		return null === $policy ? '' : $policy['change_note'];
	}

	/**
	 * Thumbnail note: "In N galleries" for each file on screen that a gallery uses.
	 *
	 * Counts the galleries the section would list for the user (every one, not
	 * only the listed page). A gallery uses a file under the same rule that
	 * guards media deletion (Gallery_Pipeline::used_attachment_ids()): its
	 * tiles, a content block background or a before/after image, and what a
	 * hook adds (a bound gallery's folder files). One pass over the galleries
	 * for all ids, a page of them at a time.
	 *
	 * @param int[]           $object_ids Attachment ids on screen (the library sends ≤ 200).
	 * @param \WP_User|object $user       Current user.
	 * @return array<int, string> Note text by attachment id; files in no gallery are left out.
	 */
	public static function usage_notes( array $object_ids, $user ) {
		$counts = array_fill_keys( array_map( 'intval', $object_ids ), 0 );
		if ( empty( $counts ) ) {
			return array();
		}

		$page = 1;
		do {
			$page_ids = self::gallery_page( $user, self::ROWS_LIMIT, $page++ );
			$counts   = self::add_uses( self::editable( $page_ids, $user ), $counts );
		} while ( self::ROWS_LIMIT === count( $page_ids ) );

		$notes = array();
		foreach ( array_filter( $counts ) as $attachment_id => $count ) {
			/* translators: %s: number of galleries that use the file. */
			$notes[ $attachment_id ] = sprintf( _n( 'In %s gallery', 'In %s galleries', $count, 'modula-best-grid-gallery' ), number_format_i18n( $count ) );
		}
		return $notes;
	}

	/**
	 * @param int[]           $gallery_ids Galleries to read (their posts and meta are primed).
	 * @param array<int, int> $counts      Uses so far by attachment id.
	 * @return array<int, int> The counts plus these galleries' uses.
	 */
	private static function add_uses( array $gallery_ids, array $counts ) {
		$attachment_ids = array_keys( $counts );
		foreach ( $gallery_ids as $gallery_id ) {
			$used = Gallery_Pipeline::used_attachment_ids( self::stored_rows( $gallery_id ), $gallery_id, $attachment_ids, $gallery_ids );
			foreach ( $used as $attachment_id ) {
				++$counts[ $attachment_id ];
			}
		}
		return $counts;
	}

	/**
	 * @param int $gallery_id Gallery post ID.
	 * @return array|null "Edit gallery" with the gallery's edit address (it opens
	 *                    the classic or the Beta editor), or null when there is none.
	 */
	private static function edit_link( $gallery_id ) {
		$url = get_edit_post_link( $gallery_id, 'raw' );
		if ( ! is_string( $url ) || '' === $url ) {
			return null;
		}
		return array(
			'label' => __( 'Edit gallery', 'modula-best-grid-gallery' ),
			'url'   => $url,
		);
	}

	/**
	 * The gallery a row id names, when the section lists it for the user.
	 *
	 * @param string          $row_id Gallery post ID as a string.
	 * @param \WP_User|object $user   Current user.
	 * @return int Gallery post ID, or 0 for a malformed id or a gallery the user cannot open here.
	 */
	public static function listed_gallery_id( $row_id, $user ) {
		$gallery_id = ctype_digit( (string) $row_id ) ? (int) $row_id : 0;
		return self::is_listed_gallery( $gallery_id, $user ) ? $gallery_id : 0;
	}

	/**
	 * Whether the section lists this gallery for the user: a gallery, not
	 * trashed, that the user can edit. The same rule as rows().
	 *
	 * @param int             $gallery_id Post ID.
	 * @param \WP_User|object $user       Current user.
	 * @return bool
	 */
	private static function is_listed_gallery( $gallery_id, $user ) {
		$post = $gallery_id > 0 ? get_post( $gallery_id ) : null;
		return $post
			&& 'modula-gallery' === $post->post_type
			&& in_array( $post->post_status, self::LISTED_STATUSES, true )
			&& user_can( $user, 'edit_post', $gallery_id );
	}

	/**
	 * One page of listed galleries, most recently modified first, before the
	 * per-gallery edit check.
	 *
	 * @param \WP_User|object $user     Current user.
	 * @param int             $per_page Page size.
	 * @param int             $page     Page, from 1.
	 * @return int[]
	 */
	private static function gallery_page( $user, $per_page, $page ) {
		return self::gallery_ids(
			$user,
			array(
				'posts_per_page' => $per_page,
				'paged'          => $page,
				'orderby'        => 'modified',
				'order'          => 'DESC',
			)
		);
	}

	/**
	 * Listed galleries for the user, before the per-gallery edit check.
	 *
	 * @param \WP_User|object $user  Current user.
	 * @param array           $query Page size, page, order and any search (get_posts arguments).
	 * @return int[]
	 */
	private static function gallery_ids( $user, array $query ) {
		$args = array_merge(
			array(
				'post_type'     => 'modula-gallery',
				'post_status'   => self::LISTED_STATUSES,
				'fields'        => 'ids',
				'no_found_rows' => true,
			),
			$query
		);
		// Without edit_others_posts only the user's own galleries can pass the edit
		// check, so the query asks for those and the page is not emptied by it.
		$type = get_post_type_object( 'modula-gallery' );
		if ( ! $type || ! user_can( $user, $type->cap->edit_others_posts ) ) {
			$args['author'] = (int) $user->ID;
		}
		$ids = array_map( 'intval', get_posts( $args ) );
		// An ids query caches no post; the edit check, the title and the rows
		// read each gallery's post and meta, so read them once for the page.
		if ( array() !== $ids ) {
			_prime_post_caches( $ids, false, true );
		}
		return $ids;
	}

	/**
	 * @param int[]           $gallery_ids Gallery post IDs.
	 * @param \WP_User|object $user        Current user.
	 * @return int[] The ones the user can edit, in the same order.
	 */
	private static function editable( array $gallery_ids, $user ) {
		$ids = array();
		foreach ( $gallery_ids as $gallery_id ) {
			if ( user_can( $user, 'edit_post', $gallery_id ) ) {
				$ids[] = $gallery_id;
			}
		}
		return $ids;
	}

	/**
	 * @param int $gallery_id Gallery post ID.
	 * @return string The title, or "(no title)" so the row keeps a label.
	 */
	public static function title( $gallery_id ) {
		$post  = get_post( $gallery_id );
		$title = $post ? trim( (string) $post->post_title ) : '';
		return '' === $title ? __( '(no title)', 'modula-best-grid-gallery' ) : $title;
	}

	/**
	 * The gallery's image files in gallery order, each once.
	 *
	 * Content blocks, shortcodes and video rows are tiles, not attachments, so
	 * they are skipped without changing the order of the files around them.
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return int[] Attachment ids.
	 */
	public static function file_ids( $gallery_id ) {
		return self::catalog_file_ids( self::catalog( $gallery_id ) );
	}

	/**
	 * The files of many galleries, each as file_ids() gives it, for a list:
	 * the galleries' posts and meta are read once for all of them, and the
	 * rows hook is told the batch, so it can read their sources once too.
	 *
	 * @param int[] $gallery_ids Gallery post IDs (callers bound the list).
	 * @return array<int, int[]> Attachment ids by gallery id.
	 */
	public static function file_ids_by_gallery( array $gallery_ids ) {
		if ( array() === $gallery_ids ) {
			return array();
		}
		_prime_post_caches( $gallery_ids, false, true );

		$files = array();
		foreach ( $gallery_ids as $gallery_id ) {
			$files[ $gallery_id ] = self::catalog_file_ids( self::catalog( $gallery_id, $gallery_ids ) );
		}
		return $files;
	}

	/**
	 * @param array $catalog Rows the gallery shows.
	 * @return int[] Their image files in order, each once.
	 */
	private static function catalog_file_ids( array $catalog ) {
		$ids = array();
		foreach ( $catalog as $row ) {
			$id = self::file_row_id( $row );
			if ( $id > 0 ) {
				$ids[ $id ] = $id;
			}
		}
		return array_values( $ids );
	}

	/**
	 * The attachment a gallery row shows as a file.
	 *
	 * @param mixed $row Gallery row.
	 * @return int Attachment id, or 0 for a content block, shortcode, the gallery's own video or malformed row.
	 */
	public static function file_row_id( $row ) {
		// A bound gallery's video item is one of its bind target's files.
		$source_video = Adapter::source_video_attachment_id( $row );
		if ( $source_video > 0 ) {
			return $source_video;
		}
		if ( ! is_array( $row ) || ! isset( $row['id'] ) || ! is_numeric( $row['id'] ) ) {
			return 0;
		}
		if ( 'images' !== Listing_Gallery_Item_Counts::row_count_key( $row ) ) {
			return 0;
		}
		return max( 0, (int) $row['id'] );
	}

	/**
	 * The gallery's stored rows, read as its visitors get them: a Beta
	 * gallery's v2 rows, or its `modula-images` while it has none yet; a
	 * classic gallery's `modula-images`. The Content page reads the same list
	 * (Listing_Gallery_Items::catalog() owns the rule), so a photos pane
	 * position is a stored row's place.
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return array
	 */
	public static function stored_rows( $gallery_id ) {
		return Listing_Gallery_Items::catalog( $gallery_id );
	}

	/**
	 * The rows the gallery shows here (Gallery_Pipeline::item_rows(), reader
	 * `media_library`, which sends no remote request: the grid asks on every
	 * query).
	 *
	 * @param int   $gallery_id  Gallery post ID.
	 * @param int[] $gallery_ids The galleries this read goes through, when it reads several.
	 * @return array
	 */
	private static function catalog( $gallery_id, array $gallery_ids = array() ) {
		$context = array( 'reader' => 'media_library' );
		if ( array() !== $gallery_ids ) {
			$context['gallery_ids'] = $gallery_ids;
		}
		return Gallery_Pipeline::item_rows( self::stored_rows( $gallery_id ), $gallery_id, $context );
	}
}
