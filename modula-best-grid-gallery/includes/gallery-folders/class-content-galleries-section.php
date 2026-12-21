<?php
/**
 * The Galleries section of the Content page's gallery folders sidebar
 * (content-folders ticket 12): every gallery the Content page lists, chosen
 * to show its photos, dragged onto a folder to file it.
 *
 * @package Modula
 */

namespace Modula\Gallery_Folders;

use Modula\Media_Library\Galleries_Section;
use Modula\V2\Rest\Content_Page_Controller;

defined( 'ABSPATH' ) || exit;

/**
 * A host section of the gallery folder scope, and the one owner of "the
 * galleries a user can open on the Content page" (content-folders ticket 18):
 * live galleries the user may read and edit (the photos pane's and the row
 * preview's rule), by title, the first ROWS_LIMIT or a title search of
 * SEARCH_LIMIT. The section's rows, its search, its total and the photos
 * pane's "Move to gallery" choices all come from it. Choosing a row is the
 * Content page's to show; the library only reports it.
 */
final class Content_Galleries_Section {

	/**
	 * Most galleries the section lists, by title. The library does not page
	 * host rows, so the host bounds them; the section's heading counts every
	 * gallery and its search reaches the others.
	 */
	const ROWS_LIMIT = 200;

	/** Most galleries one section search returns, by title. */
	const SEARCH_LIMIT = 50;

	/**
	 * Register the section for the gallery folder scope, before Albums.
	 *
	 * Runs on `init` (labels are translated), after the scope.
	 *
	 * @return void
	 */
	public static function register() {
		if ( ! function_exists( 'wpchill_folders_register_host_section' ) ) {
			return;
		}

		wpchill_folders_register_host_section(
			array(
				'scope'        => Gallery_Scope::ID,
				// One id for a gallery row in either sidebar: `host:galleries:{id}`.
				'id'           => Galleries_Section::ID,
				'label'        => __( 'Galleries', 'modula-best-grid-gallery' ),
				'search_label' => __( 'Search galleries', 'modula-best-grid-gallery' ),
				'object_rows'  => true,
				'rows'         => array( self::class, 'rows' ),
				'search'       => array( self::class, 'search' ),
				'total'        => array( self::class, 'total' ),
			)
		);
	}

	/**
	 * The section's list: the first ROWS_LIMIT galleries the user can open,
	 * by title, and the gallery the user has chosen even when it lies beyond
	 * them, so its row is marked.
	 *
	 * @param \WP_User|object $user Current user.
	 * @return array[] `{ id, label, count, accepts, takes_entries }` rows; none for a user who may not list galleries.
	 */
	public static function rows( $user ) {
		$posts  = self::openable_posts( $user, '' );
		$chosen = self::chosen_gallery( $user, $posts );
		if ( null !== $chosen ) {
			$posts[] = $chosen;
			usort(
				$posts,
				static function ( $a, $b ) {
					return strnatcasecmp( Content_Page_Controller::listing_display_title( $a ), Content_Page_Controller::listing_display_title( $b ) );
				}
			);
		}
		return self::gallery_rows( $posts, $user );
	}

	/**
	 * The section's search: galleries the user can open whose title matches,
	 * among all of them, one page by title. The library passes trimmed,
	 * non-empty text of at most 100 characters.
	 *
	 * @param string          $search Search text.
	 * @param \WP_User|object $user   Current user.
	 * @return array[] `{ id, label, count, accepts, takes_entries }` rows, at most SEARCH_LIMIT.
	 */
	public static function search( $search, $user ) {
		return self::gallery_rows( self::openable_posts( $user, (string) $search ), $user );
	}

	/**
	 * The ids of the galleries the user can open: the section's list, or its
	 * search. "Move to gallery" offers these (less the ones that cannot take
	 * items), so the menu and the drop targets are the same galleries.
	 *
	 * @param \WP_User|object $user   Current user.
	 * @param string          $search Typed text; '' for the list.
	 * @return int[] By title.
	 */
	public static function gallery_ids( $user, $search = '' ) {
		return array_map(
			static function ( $post ) {
				return (int) $post->ID;
			},
			self::openable_posts( $user, trim( (string) $search ) )
		);
	}

	/**
	 * @param \WP_User|object $user   Current user.
	 * @param string          $search Search text, '' for the first page by title.
	 * @return \WP_Post[] The galleries the user can open (the photos pane's rule), by title.
	 */
	private static function openable_posts( $user, $search ) {
		$page  = '' === $search
			? array( 'posts_per_page' => self::ROWS_LIMIT )
			: array(
				's'              => $search,
				'search_columns' => array( 'post_title' ),
				'posts_per_page' => self::SEARCH_LIMIT,
			);
		$query = self::query( $user, array_merge( $page, array( 'no_found_rows' => true ) ) );
		if ( null === $query ) {
			return array();
		}
		return array_values(
			array_filter(
				$query->posts,
				static function ( $post ) use ( $user ) {
					return user_can( $user, 'edit_post', (int) $post->ID );
				}
			)
		);
	}

	/**
	 * The gallery the user chose on the Content page (the saved view), when
	 * it is not among the listed ones and the user can still open it.
	 *
	 * @param \WP_User|object $user   Current user.
	 * @param \WP_Post[]      $listed The listed galleries.
	 * @return \WP_Post|null
	 */
	private static function chosen_gallery( $user, array $listed ) {
		if ( ! function_exists( 'wpchill_folders_parse_host_view' ) || get_current_user_id() !== (int) $user->ID ) {
			return null;
		}
		$view = Content_Page_Controller::saved_listing_view();
		$row  = isset( $view['folderView'] ) ? wpchill_folders_parse_host_view( $view['folderView'] ) : null;
		if ( ! is_array( $row ) || Galleries_Section::ID !== $row['section'] || ! ctype_digit( (string) $row['row'] ) ) {
			return null;
		}
		$gallery_id = (int) $row['row'];
		foreach ( $listed as $post ) {
			if ( (int) $post->ID === $gallery_id ) {
				return null;
			}
		}
		if ( 0 === Galleries_Section::listed_gallery_id( (string) $gallery_id, $user ) ) {
			return null;
		}
		$post     = get_post( $gallery_id );
		$readable = $post && ( 'private' !== $post->post_status || user_can( $user, 'read_post', $gallery_id ) );
		return $readable ? $post : null;
	}

	/**
	 * The heading's count: every gallery the section would list (before the
	 * per-gallery edit check, which only an author's published gallery
	 * without the right to edit it fails).
	 *
	 * @param \WP_User|object $user Current user.
	 * @return int
	 */
	public static function total( $user ) {
		$query = self::query(
			$user,
			array(
				'posts_per_page'         => 1,
				'fields'                 => 'ids',
				'no_found_rows'          => false,
				'update_post_meta_cache' => false,
			)
		);
		return null === $query ? 0 : (int) $query->found_posts;
	}

	/**
	 * Live galleries by title that the user may read (`perm`, as the table
	 * lists them) and, without `edit_others_posts`, the user's own: only those
	 * can pass the edit check, so a page is not emptied by it.
	 *
	 * @param \WP_User|object $user  Current user.
	 * @param array           $query Page size, search and what to read.
	 * @return \WP_Query|null Null when the user may not list galleries on the Content page.
	 */
	private static function query( $user, array $query ) {
		$type = get_post_type_object( Gallery_Scope::POST_TYPE );
		if ( ! $type || ! user_can( $user, $type->cap->edit_posts ) ) {
			return null;
		}

		$args = array_merge(
			array(
				'post_type'              => Gallery_Scope::POST_TYPE,
				'post_status'            => Content_Page_Controller::LIVE_STATUSES,
				'perm'                   => 'readable',
				'orderby'                => 'title',
				'order'                  => 'ASC',
				'ignore_sticky_posts'    => true,
				'update_post_meta_cache' => true,
				'update_post_term_cache' => false,
			),
			$query
		);
		if ( ! user_can( $user, $type->cap->edit_others_posts ) ) {
			$args['author'] = (int) $user->ID;
		}
		return new \WP_Query( $args );
	}

	/**
	 * The rows of these galleries: the title the table shows, and whether the
	 * photos pane's items can be dropped on it (`takes_entries`, ticket 15).
	 * No number (`count` null): beside folder rows that count galleries, an
	 * item count read as a gallery count; the photos pane says it (ticket 18).
	 *
	 * @param \WP_Post[]      $posts Galleries, their meta read with them.
	 * @param \WP_User|object $user  Current user.
	 * @return array[] `{ id, label, count, accepts, takes_entries }` rows.
	 */
	private static function gallery_rows( array $posts, $user ) {
		$rows = array();
		foreach ( $posts as $post ) {
			$row = array(
				'id'            => (string) $post->ID,
				'label'         => Content_Page_Controller::listing_display_title( $post ),
				'count'         => null,
				'accepts'       => false,
				'takes_entries' => Gallery_Item_Move::can_move( (int) $post->ID, $user ),
			);
			// The Media Library's row filter (documented at its owner): a
			// bound gallery carries the same link mark in both sidebars.
			$rows[] = apply_filters( Galleries_Section::ROW_FILTER, $row, (int) $post->ID );
		}
		return $rows;
	}
}
