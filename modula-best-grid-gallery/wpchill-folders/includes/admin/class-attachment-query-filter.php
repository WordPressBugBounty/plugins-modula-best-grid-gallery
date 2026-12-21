<?php
/**
 * Map REST folder views onto WP attachment query args.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Admin;

use WPChill\Folders\Favorites\Favorite_Repository;
use WPChill\Folders\Folders\Folder_Repository;
use WPChill\Folders\Hosts\Host_Slot_Service;
use WPChill\Folders\Memberships\Membership_Repository;
use WPChill\Folders\Rest\Host_Slots_Controller;
use WPChill\Folders\Rest\Status_Controller;
use WPChill\Folders\Storage\Source_Group_Summaries;

defined( 'ABSPATH' ) || exit;

/**
 * Class Attachment_Query_Filter
 */
final class Attachment_Query_Filter {

	/**
	 * @var Membership_Repository
	 */
	private $memberships;

	/**
	 * @var Folder_Repository
	 */
	private $folders;

	/**
	 * @var Favorite_Repository|null
	 */
	private $favorites = null;

	/**
	 * @param Membership_Repository $memberships Membership store.
	 * @param Folder_Repository     $folders     Folder store.
	 */
	public function __construct( Membership_Repository $memberships, Folder_Repository $folders ) {
		$this->memberships = $memberships;
		$this->folders     = $folders;
	}

	/**
	 * Per-site stars for the Favorites view; without them it shows nothing.
	 *
	 * @param Favorite_Repository $favorites Favorites store.
	 * @return void
	 */
	public function set_favorites( Favorite_Repository $favorites ) {
		$this->favorites = $favorites;
	}

	/**
	 * Apply All / Uncategorized / Favorites / media folder id to attachment query args.
	 *
	 * Semantics match REST GET /objects?folder=.
	 *
	 * @param array      $query_args WP_Query-style args.
	 * @param string|int $folder     all|uncategorized|favorites|folder id.
	 * @return array
	 */
	public function apply( array $query_args, $folder ) {
		if ( null !== Host_Slot_Service::parse_view( $folder ) ) {
			return $this->apply_host_row( $query_args, $folder );
		}

		if ( $this->is_storage_organizer_view( $folder ) ) {
			$query_args['post__in'] = array( 0 );
			return $query_args;
		}

		$folder = $this->normalize_folder( $folder );

		if ( 'all' === $folder ) {
			return $query_args;
		}

		if ( 'uncategorized' === $folder ) {
			return $this->apply_uncategorized( $query_args );
		}

		if ( 'favorites' === $folder ) {
			return $this->apply_favorites( $query_args );
		}

		return $this->apply_folder( $query_args, (int) $folder );
	}

	/**
	 * Drop the library query flag so WP_Query does not see it.
	 *
	 * @param array $query_args Query args that may include wpchill_folder.
	 * @return array
	 */
	public function strip_folder_arg( array $query_args ) {
		unset( $query_args['wpchill_folder'] );
		return $query_args;
	}

	/**
	 * @param array $query_args Query args.
	 * @param int   $folder_id  Media folder id.
	 * @return array
	 */
	private function apply_folder( array $query_args, $folder_id ) {
		$ids = array();
		if ( $folder_id > 0 && null !== $this->folders->find( $folder_id ) ) {
			$ids = $this->memberships->object_ids_in_folder( $folder_id, 'attachment' );
		}

		return $this->restrict_to( $query_args, $ids );
	}

	/**
	 * The starred attachments (the same stars as the Folders workspace).
	 * Stars belong to the library: a user without its capability sees none.
	 *
	 * @param array $query_args Query args.
	 * @return array
	 */
	private function apply_favorites( array $query_args ) {
		$ids = array();
		if ( null !== $this->favorites && true === Status_Controller::can_view_status() ) {
			$ids = $this->favorites->object_ids( 'attachment' );
		}

		return $this->restrict_to( $query_args, $ids );
	}

	/**
	 * Keep only these attachments (within any existing post__in), in the order
	 * given here, so a view that orders by `post__in` keeps its own order;
	 * none matches no attachment.
	 *
	 * @param array $query_args Query args.
	 * @param array $ids        Attachment ids.
	 * @return array
	 */
	private function restrict_to( array $query_args, array $ids ) {
		$ids = array_map( 'intval', $ids );
		if ( ! empty( $query_args['post__in'] ) ) {
			$existing = array_map( 'intval', (array) $query_args['post__in'] );
			$ids      = array_values( array_intersect( $ids, $existing ) );
		}

		$query_args['post__in'] = empty( $ids ) ? array( 0 ) : $ids;
		return $query_args;
	}

	/**
	 * A host section row: the objects its host lists, in the host's order.
	 *
	 * @param array  $query_args Query args.
	 * @param string $view       `host:{section}:{row}`.
	 * @return array
	 */
	private function apply_host_row( array $query_args, $view ) {
		$ids        = Host_Slots_Controller::service()->object_ids_for_view( $view, Host_Slots_Controller::current_user() );
		$query_args = $this->restrict_to( $query_args, $ids );
		if ( array( 0 ) !== $query_args['post__in'] ) {
			$query_args['orderby'] = 'post__in';
		}
		return $query_args;
	}

	/**
	 * @param array $query_args Query args.
	 * @return array
	 */
	private function apply_uncategorized( array $query_args ) {
		$assigned = array_map( 'intval', array_keys( $this->memberships->folder_map_for_type( 'attachment' ) ) );
		if ( empty( $assigned ) ) {
			return $query_args;
		}

		if ( ! empty( $query_args['post__in'] ) ) {
			$kept                   = array_values( array_diff( array_map( 'intval', (array) $query_args['post__in'] ), $assigned ) );
			$query_args['post__in'] = empty( $kept ) ? array( 0 ) : $kept;
			return $query_args;
		}

		$existing                   = isset( $query_args['post__not_in'] ) ? array_map( 'intval', (array) $query_args['post__not_in'] ) : array();
		$query_args['post__not_in'] = array_values( array_unique( array_merge( $existing, $assigned ) ) );
		return $query_args;
	}

	/**
	 * @param mixed $folder Raw folder view.
	 * @return string|int
	 */
	public function normalize_folder( $folder ) {
		if ( is_int( $folder ) ) {
			return $folder > 0 ? $folder : 'all';
		}

		if ( null !== Host_Slot_Service::parse_view( $folder ) ) {
			return $folder;
		}

		if ( is_string( $folder ) ) {
			$trimmed = strtolower( trim( $folder ) );
			if ( in_array( $trimmed, array( 'all', 'uncategorized', 'favorites' ), true ) ) {
				return $trimmed;
			}
			if ( ctype_digit( $trimmed ) ) {
				$id = (int) $trimmed;
				return $id > 0 ? $id : 'all';
			}
		}

		return 'all';
	}

	/**
	 * Source group / remote prefix views are not media folders. Until ingest,
	 * browsing them must not show the previous media-folder attachment query.
	 *
	 * @param mixed $folder Raw view.
	 * @return bool
	 */
	private function is_storage_organizer_view( $folder ) {
		return Source_Group_Summaries::owns_view( $folder );
	}
}
