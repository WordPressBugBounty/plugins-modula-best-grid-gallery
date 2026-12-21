<?php
/**
 * The galleries the gallery folder scope counts and moves.
 *
 * @package Modula
 */

namespace Modula\Gallery_Folders;

use Modula\V2\Rest\Content_Page_Controller;
use WPChill\Folders\Objects\Foldable_Object_Provider;

defined( 'ABSPATH' ) || exit;

/**
 * Galleries that exist and are not trashed, by the Content page's live statuses.
 *
 * The library keeps a trashed gallery's membership and asks this provider
 * which galleries to count, so trash leaves the sidebar counts and a restore
 * brings the gallery back into its folder. Counts and id checks are bounded:
 * only All and Unfiled listings of the library's REST read every gallery.
 */
final class Gallery_Object_Provider implements Foldable_Object_Provider {

	/**
	 * Live galleries. Only the library's All and Unfiled object listings ask
	 * for them; the sidebar, moves and the Content page do not.
	 *
	 * @param string $object_type Object type.
	 * @return array[] `{ object_id, object_type }` rows; none for another type.
	 */
	public function list_objects( $object_type = Gallery_Scope::POST_TYPE ) {
		if ( Gallery_Scope::POST_TYPE !== $object_type ) {
			return array();
		}

		$ids = get_posts(
			array(
				'post_type'      => Gallery_Scope::POST_TYPE,
				'post_status'    => Content_Page_Controller::LIVE_STATUSES,
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'orderby'        => 'ID',
				'order'          => 'ASC',
				'no_found_rows'  => true,
			)
		);
		return array_map(
			static function ( $gallery_id ) {
				return array(
					'object_id'   => (int) $gallery_id,
					'object_type' => Gallery_Scope::POST_TYPE,
				);
			},
			$ids
		);
	}

	/**
	 * Count live galleries from WordPress's per-status post counts (one
	 * cached query), as the current user's table lists them: another user's
	 * private gallery only for a user who may read it (`readable`).
	 *
	 * @param string $object_type Object type.
	 * @return int
	 */
	public function count_objects( $object_type = Gallery_Scope::POST_TYPE ) {
		if ( Gallery_Scope::POST_TYPE !== $object_type ) {
			return 0;
		}

		$by_status = (array) wp_count_posts( Gallery_Scope::POST_TYPE, 'readable' );
		$count     = 0;
		foreach ( Content_Page_Controller::LIVE_STATUSES as $status ) {
			$count += isset( $by_status[ $status ] ) ? (int) $by_status[ $status ] : 0;
		}
		return $count;
	}

	/**
	 * Count live galleries outside a set (the library's Unfiled count).
	 *
	 * @param int[]  $object_ids  Gallery ids to leave out.
	 * @param string $object_type Object type.
	 * @return int
	 */
	public function count_objects_not_in( array $object_ids, $object_type = Gallery_Scope::POST_TYPE ) {
		return max( 0, $this->count_objects( $object_type ) - count( $this->existing_object_ids( $object_ids, $object_type ) ) );
	}

	/**
	 * The live galleries among the ids that the current user may read, in one
	 * query of those ids (the table's rule, so folder counts agree with it).
	 * The query loads the posts, so the move check that follows (the post
	 * type and `edit_post` of each) reads them from the post cache.
	 *
	 * @param int[]  $object_ids  Gallery ids (the library bounds the list).
	 * @param string $object_type Object type.
	 * @return int[] The live gallery ids, in the order given; none for another type.
	 */
	public function existing_object_ids( array $object_ids, $object_type = Gallery_Scope::POST_TYPE ) {
		$ids = array();
		foreach ( $object_ids as $object_id ) {
			if ( (int) $object_id > 0 ) {
				$ids[ (int) $object_id ] = (int) $object_id;
			}
		}
		if ( Gallery_Scope::POST_TYPE !== $object_type || array() === $ids ) {
			return array();
		}

		$posts = get_posts(
			array(
				'post_type'              => Gallery_Scope::POST_TYPE,
				'post_status'            => Content_Page_Controller::LIVE_STATUSES,
				'post__in'               => array_values( $ids ),
				'perm'                   => 'readable',
				'posts_per_page'         => count( $ids ),
				'no_found_rows'          => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
			)
		);
		$live  = array();
		foreach ( $posts as $post ) {
			$live[ (int) $post->ID ] = true;
		}
		return array_values( array_intersect_key( $ids, $live ) );
	}
}
