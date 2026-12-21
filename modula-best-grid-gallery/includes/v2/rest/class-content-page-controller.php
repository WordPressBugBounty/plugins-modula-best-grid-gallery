<?php
/**
 * Modula v2 REST: content page index (the `/listing` routes).
 *
 * @package Modula
 */

namespace Modula\V2\Rest;

use Modula\Gallery_Folders\Gallery_Folder_Listing;
use Modula\Gallery_Folders\Gallery_Item_Move;
use Modula\Media_Library\Albums_Section;
use Modula\Media_Library\Galleries_Section;

defined( 'ABSPATH' ) || exit;

/**
 * Class Content_Page_Controller
 *
 * Formerly Listing_Controller, still aliased (see Loader::load()). The page
 * slug, the `/listing` routes and the view meta key keep their listing names:
 * saved URLs, Pro and stored user meta depend on them (ADR 0055).
 */
class Content_Page_Controller {

	const NAMESPACE = 'modula/v2';

	const PAGE_SLUG = 'modula-gallery-listing';

	const VIEW_META_KEY = 'modula_gallery_listing_view';

	/**
	 * Statuses behind the All segment and `status=all`: every status except trash.
	 */
	const LIVE_STATUSES = array( 'publish', 'draft', 'private', 'pending', 'future' );

	/**
	 * Status segments and the statuses each one lists.
	 */
	const SEGMENT_STATUSES = array(
		'all'     => self::LIVE_STATUSES,
		'publish' => array( 'publish' ),
		'draft'   => array( 'draft' ),
		'trash'   => array( 'trash' ),
	);

	/**
	 * Content sections and the post types each one lists, before capability filtering.
	 * Proofing also adds the has-proofing clause (see listing_filters_from_request()).
	 */
	const SECTION_POST_TYPES = array(
		'all'       => array( 'modula-gallery', 'modula-album' ),
		'galleries' => array( 'modula-gallery' ),
		'albums'    => array( 'modula-album' ),
		'proofing'  => array( 'modula-gallery' ),
	);

	/**
	 * How each gallery settings meta stores Client proofing on, as the text of
	 * its value: the new editor saves `modula_settings_v2` as JSON
	 * (`"proofing":{"imageProofing":true}`) and the flat copy with a boolean;
	 * the classic editor saves the flat setting as 1 or "1". The has-proofing
	 * clause matches these (serialized forms end at `;`, so `i:1` is not
	 * `i:10`), and gallery_has_proofing() reads the same values decoded.
	 */
	const PROOFING_ON_STORED = array(
		'modula-settings'    => array( '"image_proofing";b:1;', '"image_proofing";i:1;', '"image_proofing";s:1:"1";' ),
		'modula_settings_v2' => array( '"imageProofing":true' ),
	);

	/**
	 * Flat `image_proofing` values that mean on, decoded from PROOFING_ON_STORED's flat forms.
	 */
	const PROOFING_ON_FLAT_VALUES = array( true, 1, '1' );

	/**
	 * Statuses the Status column filter can pick.
	 */
	const COLUMN_FILTER_STATUSES = array( 'publish', 'draft', 'private' );

	/**
	 * Rows per page the saved view accepts.
	 */
	const PER_PAGE_OPTIONS = array( 10, 20, 30, 50, 100 );

	/**
	 * Sort fields the saved view accepts (the ones the content page maps to an orderby).
	 */
	const VIEW_SORT_FIELDS = array( 'updated', 'modified', 'date', 'created', 'title', 'gallery' );

	/**
	 * A product type key: the row type, then the gallery type or album type slug.
	 */
	const PRODUCT_TYPE_KEY_PATTERN = '/^(gallery|album):[a-z0-9_-]+$/';

	/**
	 * The sidebar filters (`folder`, `album`) each content section takes
	 * (content-folders ticket 16). Proofing is a filter of galleries, so it
	 * takes what Galleries takes. A folder or Unfiled holds galleries only, so
	 * Albums takes an album (its nested albums) and ignores a folder. The
	 * Content page keeps the same table (`SECTION_FOLDER_VIEWS`).
	 */
	const SECTION_SIDEBAR_FILTERS = array(
		'all'       => array( 'folder', 'album' ),
		'galleries' => array( 'folder', 'album' ),
		'albums'    => array( 'album' ),
		'proofing'  => array( 'folder', 'album' ),
	);

	/**
	 * Folder views without a filter (All galleries) and of galleries in no folder
	 * (Unfiled), named as wpchill-folders and its organizer sidebar name them.
	 */
	const FOLDER_VIEW_ALL     = 'all';
	const FOLDER_VIEW_UNFILED = 'uncategorized';

	/**
	 * A `/listing` `folder`: All, Unfiled or a positive gallery folder id.
	 */
	const FOLDER_PARAM_PATTERN = '/^(' . self::FOLDER_VIEW_ALL . '|' . self::FOLDER_VIEW_UNFILED . '|[1-9][0-9]*)$/';

	/**
	 * A `/listing` `album`: a positive album id. The sections it narrows are
	 * in SECTION_SIDEBAR_FILTERS.
	 */
	const ALBUM_PARAM_PATTERN = '/^[1-9][0-9]*$/';

	/**
	 * Filter through which the albums owner (Modula Pro, with the Albums
	 * extension) answers what an album holds:
	 * `apply_filters( ALBUM_FILTER_HOOK, null, int $album_id, WP_User $user )`
	 * → `array{ name: string, gallery_ids: int[], album_ids?: int[] }` for an
	 * album the user may list (its direct gallery and album members), or null.
	 * Nobody answering means no such album. `album_ids` arrived with
	 * content-folders ticket 13; an owner without it answers galleries only.
	 */
	const ALBUM_FILTER_HOOK = 'modula_content_listing_album';

	/**
	 * Filter through which an extension adds badges beside a gallery row's
	 * title (content-folders ticket 22: Pro's bound gallery badge):
	 * `apply_filters( GALLERY_BADGES_FILTER, array(), int $gallery_id )`
	 * → `array{ id: string, label: string, description?: string, icon?: string }[]`.
	 * `description` is the full text for the tooltip and screen readers (the
	 * label when absent); `icon` is a key the Content page knows (`link`).
	 * Both arrived with folders-testing-945 ticket 30, in the same unreleased
	 * version as the filter. Runs once per row of the page,
	 * after the page's post meta is read; a callback that needs more should
	 * keep its reads bounded. Nobody answering means no extra badge.
	 */
	const GALLERY_BADGES_FILTER = 'modula_content_listing_gallery_badges';

	/** Items one page of a gallery's photos pane shows by default (`/listing/{id}/items`). */
	const GALLERY_ITEMS_PER_PAGE = 60;

	/** Most items one page of a gallery's photos pane may ask for. */
	const GALLERY_ITEMS_MAX_PER_PAGE = 100;

	/**
	 * @return void
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
		add_action( 'trashed_post', array( __CLASS__, 'clear_listing_totals_transient' ) );
		add_action( 'untrashed_post', array( __CLASS__, 'clear_listing_totals_transient' ) );
		add_action( 'before_delete_post', array( __CLASS__, 'clear_listing_totals_transient' ) );
		// Creating a gallery or album and changing its status (publish, draft,
		// private) change the tab totals too; every save runs this hook.
		add_action( 'transition_post_status', array( __CLASS__, 'clear_listing_totals_on_status_change' ), 10, 3 );
	}

	/**
	 * Drop cached header totals after trash/restore/delete.
	 *
	 * @param int $post_id Post ID.
	 * @return void
	 */
	public static function clear_listing_totals_transient( $post_id ) {
		self::clear_listing_totals_for_type( get_post_type( $post_id ) );
	}

	/**
	 * `transition_post_status`: drop cached header totals when a gallery or
	 * album is created, saved or changes status.
	 *
	 * @param string           $new_status New status.
	 * @param string           $old_status Old status.
	 * @param \WP_Post|object  $post       The post.
	 * @return void
	 */
	public static function clear_listing_totals_on_status_change( $new_status, $old_status, $post ) {
		self::clear_listing_totals_for_type( is_object( $post ) && isset( $post->post_type ) ? $post->post_type : '' );
	}

	/**
	 * @param string|false $post_type The changed post's type.
	 * @return void
	 */
	private static function clear_listing_totals_for_type( $post_type ) {
		if ( 'modula-gallery' !== $post_type && 'modula-album' !== $post_type ) {
			return;
		}
		delete_transient( 'modula_v2_listing_totals' );
		delete_transient( 'modula_v2_listing_status_counts' );
		delete_transient( 'modula_v2_galleries_in_albums' );
	}

	/**
	 * @return void
	 */
	public static function register_routes() {
		register_rest_route(
			self::NAMESPACE,
			'/listing',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'get_listing' ),
				'permission_callback' => array( __CLASS__, 'check_list_access' ),
				'args'                => array(
					'search'      => array(
						'required'          => false,
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'status'      => array(
						'required'          => false,
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'page'        => array(
						'required'          => false,
						'type'              => 'integer',
						'default'           => 1,
						'sanitize_callback' => 'absint',
					),
					'per_page'    => array(
						'required'          => false,
						'type'              => 'integer',
						'default'           => 20,
						'sanitize_callback' => 'absint',
					),
					'orderby'     => array(
						'required'          => false,
						'type'              => 'string',
						'default'           => 'modified',
						'sanitize_callback' => 'sanitize_key',
					),
					'order'       => array(
						'required'          => false,
						'type'              => 'string',
						'default'           => 'desc',
						'sanitize_callback' => 'sanitize_key',
					),
					'type'        => array(
						'required'          => false,
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_key',
					),
					'section'     => array(
						'required' => false,
						'type'     => 'string',
						'default'  => 'all',
						'enum'     => array_keys( self::SECTION_POST_TYPES ),
					),
					'productType' => array(
						'required' => false,
						'type'     => 'array',
						'items'    => array( 'type' => 'string' ),
					),
					'hasProofing' => array(
						'required' => false,
						'type'     => 'boolean',
						'default'  => false,
					),
					'hasPassword' => array(
						'required' => false,
						'type'     => 'boolean',
						'default'  => false,
					),
					'hasVideos'   => array(
						'required' => false,
						'type'     => 'boolean',
						'default'  => false,
					),
					'folder'      => array(
						'required'          => false,
						'type'              => 'string',
						'validate_callback' => array( __CLASS__, 'validate_folder_param' ),
					),
					'album'       => array(
						'required'          => false,
						'type'              => 'string',
						'validate_callback' => array( __CLASS__, 'validate_album_param' ),
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/view',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( __CLASS__, 'get_listing_view' ),
					'permission_callback' => array( __CLASS__, 'check_list_access' ),
				),
				array(
					'methods'             => \WP_REST_Server::EDITABLE,
					'callback'            => array( __CLASS__, 'update_listing_view' ),
					'permission_callback' => array( __CLASS__, 'check_list_access' ),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/duplicate',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'duplicate_row' ),
				'permission_callback' => array( __CLASS__, 'check_duplicate_access' ),
				'args'                => array(
					'id'   => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
					'type' => array(
						'required'          => false,
						'type'              => 'string',
						'default'           => 'gallery',
						'sanitize_callback' => 'sanitize_key',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/preview',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'get_listing_row_preview' ),
				'permission_callback' => array( __CLASS__, 'check_preview_access' ),
				'args'                => array(
					'id'   => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
					'type' => array(
						'required'          => false,
						'type'              => 'string',
						'default'           => 'gallery',
						'sanitize_callback' => 'sanitize_key',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/items',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'get_gallery_items' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_items_access' ),
				'args'                => array(
					'id'       => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
					'page'     => array(
						'required'          => false,
						'type'              => 'integer',
						'default'           => 1,
						'sanitize_callback' => 'absint',
					),
					'per_page' => array(
						'required'          => false,
						'type'              => 'integer',
						'default'           => self::GALLERY_ITEMS_PER_PAGE,
						'sanitize_callback' => 'absint',
					),
					'search'   => array(
						'required'          => false,
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_text_field',
					),
				),
			)
		);

		self::register_gallery_item_move_routes();

		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/classic-editor-preference',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'mark_classic_editor_preference' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_edit_access' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/try-beta',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'try_beta_gallery' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_edit_access' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/convert-beta',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'convert_beta_gallery' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_edit_access' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/restore-classic',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'restore_classic_editor' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_edit_access' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
					),
				),
			)
		);
	}

	/**
	 * Admin URL for the gallery listing screen.
	 *
	 * @return string
	 */
	public static function admin_url() {
		return admin_url( 'edit.php?post_type=modula-gallery&page=' . self::PAGE_SLUG );
	}

	/**
	 * Listing post types the current user can edit, in listing order.
	 *
	 * Each type is checked against its own edit_posts capability: with Pro
	 * Roles, galleries and albums use their own caps (edit_galleries,
	 * edit_albums), so a role may hold one, both, or neither.
	 *
	 * @return string[] Registered post types among modula-gallery and modula-album.
	 */
	public static function listable_post_types() {
		$listable = array();
		foreach ( array( 'modula-gallery', 'modula-album' ) as $post_type ) {
			$post_type_object = get_post_type_object( $post_type );
			if ( $post_type_object && current_user_can( $post_type_object->cap->edit_posts ) ) {
				$listable[] = $post_type;
			}
		}
		return $listable;
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return bool|\WP_Error
	 */
	public static function check_list_access( $request ) {
		if ( ! self::listable_post_types() ) {
			return new \WP_Error(
				'rest_forbidden',
				__( 'Sorry, you are not allowed to list galleries.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}
		return true;
	}

	/**
	 * A gallery's photos pane needs the Content page's listing rule; which
	 * gallery's items the user may read is the row preview's rule, checked
	 * per gallery by get_gallery_items() (listed_gallery()). REST passes the
	 * request; the rule does not read it.
	 *
	 * @return bool|\WP_Error
	 */
	public static function check_gallery_items_access() {
		if ( ! in_array( 'modula-gallery', self::listable_post_types(), true ) ) {
			return new \WP_Error(
				'rest_forbidden',
				__( 'Sorry, you are not allowed to list galleries.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}
		return true;
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return bool|\WP_Error
	 */
	public static function check_duplicate_access( $request ) {
		$id = (int) $request['id'];
		if ( $id < 1 ) {
			return new \WP_Error(
				'rest_invalid_id',
				__( 'Invalid gallery.', 'modula-best-grid-gallery' ),
				array( 'status' => 400 )
			);
		}
		if ( ! current_user_can( 'edit_post', $id ) ) {
			return new \WP_Error(
				'rest_forbidden',
				__( 'Sorry, you are not allowed to duplicate this item.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}
		return true;
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return bool|\WP_Error
	 */
	public static function check_preview_access( $request ) {
		$id = (int) $request['id'];
		if ( $id < 1 ) {
			return new \WP_Error(
				'rest_invalid_id',
				__( 'Invalid listing row.', 'modula-best-grid-gallery' ),
				array( 'status' => 400 )
			);
		}
		if ( ! current_user_can( 'edit_post', $id ) ) {
			return new \WP_Error(
				'rest_forbidden',
				__( 'Sorry, you are not allowed to preview this item.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}
		return true;
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return bool|\WP_Error
	 */
	public static function check_gallery_edit_access( $request ) {
		$id = (int) $request['id'];
		if ( $id < 1 ) {
			return new \WP_Error(
				'rest_invalid_id',
				__( 'Invalid listing item.', 'modula-best-grid-gallery' ),
				array( 'status' => 400 )
			);
		}
		$type = get_post_type( $id );
		if ( 'modula-gallery' !== $type && 'modula-album' !== $type ) {
			return new \WP_Error(
				'rest_not_found',
				__( 'Item not found.', 'modula-best-grid-gallery' ),
				array( 'status' => 404 )
			);
		}
		if ( ! current_user_can( 'edit_post', $id ) ) {
			return new \WP_Error(
				'rest_forbidden',
				__( 'Sorry, you are not allowed to edit this item.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}
		return true;
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function mark_classic_editor_preference( $request ) {
		$id   = (int) $request['id'];
		$type = get_post_type( $id );
		if ( 'modula-album' === $type ) {
			if ( \Modula\V2\Beta_Settings::is_beta_album( $id ) ) {
				return new \WP_Error(
					'rest_invalid_gallery',
					__( 'This album already uses the new editor.', 'modula-best-grid-gallery' ),
					array( 'status' => 400 )
				);
			}
		} elseif ( \Modula\V2\Beta_Settings::is_beta_gallery( $id ) ) {
			return new \WP_Error(
				'rest_invalid_gallery',
				__( 'This gallery already uses the new editor.', 'modula-best-grid-gallery' ),
				array( 'status' => 400 )
			);
		}

		\Modula\V2\Beta_Settings::mark_classic_editor_preference( $id );
		self::clear_listing_totals_transient( $id );

		return rest_ensure_response(
			array(
				'ok' => true,
			)
		);
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function try_beta_gallery( $request ) {
		$id = (int) $request['id'];
		if ( 'modula-album' === get_post_type( $id ) ) {
			$result = \Modula\V2\Admin\Beta_Gallery_Admin::duplicate_as_beta_album( $id );
		} else {
			$result = \Modula\V2\Admin\Beta_Gallery_Admin::duplicate_as_beta_gallery( $id );
		}
		if ( is_wp_error( $result ) ) {
			$status = (int) $result->get_error_data( 'status' );
			if ( $status < 400 ) {
				$status = 500;
			}
			return new \WP_Error(
				$result->get_error_code(),
				$result->get_error_message(),
				array( 'status' => $status )
			);
		}

		self::clear_listing_totals_transient( $id );

		$edit_url = get_edit_post_link( $result, 'raw' );
		$status   = get_post_status( $result );

		return rest_ensure_response(
			array(
				'id'      => $result,
				'editUrl' => $edit_url ? $edit_url : '',
				'status'  => $status ? $status : 'draft',
			)
		);
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function convert_beta_gallery( $request ) {
		$id = (int) $request['id'];
		if ( 'modula-album' === get_post_type( $id ) ) {
			$result = \Modula\V2\Admin\Beta_Gallery_Admin::convert_to_beta_album( $id );
		} else {
			$result = \Modula\V2\Admin\Beta_Gallery_Admin::convert_to_beta_gallery( $id );
		}
		if ( is_wp_error( $result ) ) {
			$status = (int) $result->get_error_data( 'status' );
			if ( $status < 400 ) {
				$status = 500;
			}
			return new \WP_Error(
				$result->get_error_code(),
				$result->get_error_message(),
				array( 'status' => $status )
			);
		}

		self::clear_listing_totals_transient( $id );

		$edit_url = get_edit_post_link( $result, 'raw' );

		return rest_ensure_response(
			array(
				'id'      => $result,
				'editUrl' => $edit_url ? $edit_url : '',
			)
		);
	}

	/**
	 * Restore classic editor settings from Convert backup (galleries only).
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function restore_classic_editor( $request ) {
		$id = (int) $request['id'];
		if ( 'modula-album' === get_post_type( $id ) ) {
			return new \WP_Error(
				'modula_restore_classic_album',
				__( 'Restore classic editor is not available for albums.', 'modula-best-grid-gallery' ),
				array( 'status' => 400 )
			);
		}

		$result = \Modula\V2\Admin\Beta_Gallery_Admin::restore_classic_editor_gallery( $id );
		if ( is_wp_error( $result ) ) {
			$status = (int) $result->get_error_data( 'status' );
			if ( $status < 400 ) {
				$status = 500;
			}
			return new \WP_Error(
				$result->get_error_code(),
				$result->get_error_message(),
				array( 'status' => $status )
			);
		}

		self::clear_listing_totals_transient( $id );

		$edit_url = get_edit_post_link( $result, 'raw' );

		return rest_ensure_response(
			array(
				'id'      => $result,
				'editUrl' => $edit_url ? $edit_url : '',
			)
		);
	}

	/**
	 * @param string $type Listing row type.
	 * @return string
	 */
	private static function post_type_for_row_type( $type ) {
		return 'album' === $type ? 'modula-album' : 'modula-gallery';
	}

	/**
	 * Lazy listing row preview (album members or gallery item thumbs).
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function get_listing_row_preview( $request ) {
		$id   = (int) $request['id'];
		$type = (string) $request->get_param( 'type' );
		if ( '' === $type ) {
			$type = 'gallery';
		}

		if ( ! in_array( $type, array( 'gallery', 'album' ), true ) ) {
			return new \WP_Error(
				'rest_not_found',
				__( 'Unsupported listing row type.', 'modula-best-grid-gallery' ),
				array( 'status' => 404 )
			);
		}

		if ( 'album' === $type && ! post_type_exists( 'modula-album' ) ) {
			return new \WP_Error(
				'rest_not_found',
				__( 'Album previews are not available.', 'modula-best-grid-gallery' ),
				array( 'status' => 404 )
			);
		}

		$expected_post_type = self::post_type_for_row_type( $type );
		$post               = get_post( $id );
		if ( ! $post || $expected_post_type !== $post->post_type ) {
			return new \WP_Error(
				'rest_not_found',
				__( 'Listing row not found.', 'modula-best-grid-gallery' ),
				array( 'status' => 404 )
			);
		}

		if ( 'trash' === $post->post_status ) {
			return new \WP_Error(
				'rest_forbidden',
				__( 'Trash rows have no preview.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}

		if ( 'album' === $type ) {
			return rest_ensure_response( self::build_album_preview( $post ) );
		}

		return rest_ensure_response( self::build_gallery_preview( $post ) );
	}

	/**
	 * @param \WP_Post $post Album post.
	 * @return array<string, mixed>
	 */
	private static function build_album_preview( $post ) {
		$id      = (int) $post->ID;
		$members = get_post_meta( $id, 'modula-album-galleries', true );
		if ( ! is_array( $members ) ) {
			$members = array();
		}

		$galleries = self::album_preview_galleries( $members );
		$shown     = array_slice( $galleries, 0, 8 );
		$rows      = Listing_Gallery_Items::with_batch(
			wp_list_pluck( $shown, 'ID' ),
			static function () use ( $shown ) {
				$rows = array();
				foreach ( $shown as $gallery ) {
					$rows[] = self::build_album_preview_member( $gallery );
				}
				return $rows;
			}
		);
		$edit_url  = get_edit_post_link( $id, 'raw' );

		return array(
			'type'    => 'album',
			'id'      => $id,
			'title'   => self::listing_display_title( $post ),
			'editUrl' => $edit_url ? $edit_url : '',
			'total'   => count( $galleries ),
			'members' => $rows,
		);
	}

	/**
	 * The album's galleries its preview lists: live galleries the user may
	 * edit, in the album's order. Nested albums are left out.
	 *
	 * @param array $members Album members meta.
	 * @return \WP_Post[]
	 */
	private static function album_preview_galleries( array $members ) {
		$galleries = array();
		foreach ( $members as $member ) {
			if ( ! is_array( $member ) || empty( $member['id'] ) || ! is_numeric( $member['id'] ) ) {
				continue;
			}
			$item_type = ! empty( $member['itemType'] ) ? (string) $member['itemType'] : 'modula-gallery';
			if ( 'modula-album' === $item_type ) {
				continue;
			}

			$gallery = get_post( (int) $member['id'] );
			if ( ! $gallery || 'modula-gallery' !== $gallery->post_type || 'trash' === $gallery->post_status ) {
				continue;
			}
			if ( current_user_can( 'edit_post', $gallery->ID ) ) {
				$galleries[] = $gallery;
			}
		}
		return $galleries;
	}

	/**
	 * One gallery of an album's preview.
	 *
	 * @param \WP_Post $gallery Gallery post.
	 * @return array<string, mixed>
	 */
	private static function build_album_preview_member( $gallery ) {
		$gallery_id    = (int) $gallery->ID;
		$thumbnails    = self::get_gallery_thumbnail_urls( $gallery_id, 1 );
		$edit_url      = get_edit_post_link( $gallery_id, 'raw' );
		$member_status = $gallery->post_status;
		if ( ! in_array( $member_status, array( 'publish', 'draft', 'private' ), true ) ) {
			$member_status = 'draft';
		}
		return array(
			'id'                     => $gallery_id,
			'type'                   => 'gallery',
			'title'                  => self::listing_display_title( $gallery ),
			'thumbnailUrl'           => ! empty( $thumbnails[0] ) ? $thumbnails[0] : '',
			'itemsLabel'             => self::format_gallery_items_label( self::count_gallery_items( $gallery_id ) ),
			'editUrl'                => $edit_url ? $edit_url : '',
			'isBeta'                 => \Modula\V2\Beta_Settings::is_beta_gallery( $gallery_id ),
			'classicEditorPreferred' => \Modula\V2\Beta_Settings::has_classic_editor_preference( $gallery_id ),
			'status'                 => $member_status,
		);
	}

	/**
	 * @param \WP_Post $post Gallery post.
	 * @return array<string, mixed>
	 */
	private static function build_gallery_preview( $post ) {
		$id     = (int) $post->ID;
		$counts = self::count_gallery_items( $id );
		$items  = self::get_gallery_preview_items( $id, 8 );
		$edit   = get_edit_post_link( $id, 'raw' );

		return array(
			'type'      => 'gallery',
			'id'        => $id,
			'title'     => self::listing_display_title( $post ),
			'editUrl'   => $edit ? $edit : '',
			'total'     => (int) $counts['total'],
			'items'     => $items,
			// Like the cover: with no thumbnail, the layout miniature shows instead.
			'miniature' => $items ? null : self::get_gallery_miniature( $id ),
		);
	}

	/**
	 * A gallery's photos pane: one page of its items in the gallery's order
	 * (optionally those matching "Find a photo…"), with what the pane's
	 * header shows (title, counts, folder path) and what its Edit gallery
	 * button needs (the row's editor choice fields).
	 *
	 * @param \WP_REST_Request $request Request: `id`, `page`, `per_page`, `search`.
	 * @return array<string, mixed>|\WP_Error 404 for anything but a live gallery the listing shows the user.
	 */
	public static function get_gallery_items( $request ) {
		$post = self::listed_gallery( (int) $request->get_param( 'id' ) );
		if ( null === $post ) {
			return new \WP_Error(
				'rest_not_found',
				__( 'Gallery not found.', 'modula-best-grid-gallery' ),
				array( 'status' => 404 )
			);
		}

		$id       = (int) $post->ID;
		$page     = max( 1, (int) $request->get_param( 'page' ) );
		$per_page = (int) $request->get_param( 'per_page' );
		$per_page = min( self::GALLERY_ITEMS_MAX_PER_PAGE, $per_page > 0 ? $per_page : self::GALLERY_ITEMS_PER_PAGE );
		$items    = Listing_Gallery_Items::page( $id, $page, $per_page, trim( (string) $request->get_param( 'search' ) ) );
		$edit_url = get_edit_post_link( $id, 'raw' );
		$move     = self::gallery_items_move_rights( $id );

		return rest_ensure_response(
			array(
				'id'                     => $id,
				'title'                  => self::listing_display_title( $post ),
				'status'                 => $post->post_status,
				'editUrl'                => $edit_url ? $edit_url : '',
				'isBeta'                 => \Modula\V2\Beta_Settings::is_beta_gallery( $id ),
				'classicEditorPreferred' => \Modula\V2\Beta_Settings::has_classic_editor_preference( $id ),
				'counts'                 => Listing_Gallery_Items::counts( $id ),
				// Loaded with the folders library only.
				'folder'                 => class_exists( Gallery_Folder_Listing::class, false ) ? Gallery_Folder_Listing::gallery_folder( $id ) : null,
				'canMoveItems'           => $move['canMoveItems'],
				'moveNote'               => $move['moveNote'],
				'moveLimit'              => $move['moveLimit'],
				'items'                  => $items['items'],
				'pagination'             => array(
					'total'   => $items['total'],
					'pages'   => (int) ceil( $items['total'] / $per_page ),
					'page'    => $page,
					'perPage' => $per_page,
				),
			)
		);
	}

	/**
	 * The photos pane's item move (content-folders ticket 15): the move, the
	 * "Move to gallery" choices and Undo. They come with the gallery folders,
	 * which load the operation; it checks the user on both galleries itself.
	 * The REST cookie nonce guards these writes as every write of the page.
	 *
	 * @return void
	 */
	private static function register_gallery_item_move_routes() {
		if ( ! class_exists( Gallery_Item_Move::class, false ) ) {
			return;
		}
		$id = array(
			'required'          => true,
			'type'              => 'integer',
			'sanitize_callback' => 'absint',
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/items/move',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'move_gallery_items' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_items_access' ),
				'args'                => array(
					'id'     => $id,
					'target' => $id,
					'items'  => array(
						'required' => true,
						'type'     => 'array',
						'maxItems' => Gallery_Item_Move::LIMIT,
						'items'    => array( 'type' => 'object' ),
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/items/move-targets',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'get_gallery_item_move_targets' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_items_access' ),
				'args'                => array(
					'id'     => $id,
					'search' => array(
						'required'          => false,
						'type'              => 'string',
						'default'           => '',
						'sanitize_callback' => 'sanitize_text_field',
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/items/move-undo',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'undo_gallery_item_move' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_items_access' ),
				'args'                => array(
					'token' => array(
						'required' => true,
						'type'     => 'string',
					),
				),
			)
		);

		// Ticket 20: "Remove from gallery" and its Undo, the same operation's.
		register_rest_route(
			self::NAMESPACE,
			'/listing/(?P<id>\d+)/items/remove',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'remove_gallery_items' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_items_access' ),
				'args'                => array(
					'id'    => $id,
					'items' => array(
						'required' => true,
						'type'     => 'array',
						'maxItems' => Gallery_Item_Move::LIMIT,
						'items'    => array( 'type' => 'object' ),
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/listing/items/remove-undo',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'undo_gallery_item_removal' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_items_access' ),
				'args'                => array(
					'token' => array(
						'required' => true,
						'type'     => 'string',
					),
				),
			)
		);
	}

	/**
	 * Whether the photos pane offers moving this gallery's items, and the line
	 * it shows when it cannot for the gallery itself (a classic or a bound
	 * gallery). A user who may not edit the gallery is told nothing.
	 *
	 * @param int $gallery_id A gallery the listing shows the user.
	 * @return array{canMoveItems: bool, moveNote: string, moveLimit: int}
	 */
	private static function gallery_items_move_rights( $gallery_id ) {
		// Moving comes with the gallery folders, which load the operation.
		if ( ! class_exists( Gallery_Item_Move::class, false ) ) {
			return array(
				'canMoveItems' => false,
				'moveNote'     => '',
				'moveLimit'    => 0,
			);
		}
		$refusal = Gallery_Item_Move::refusal( $gallery_id, wp_get_current_user() );
		$note    = '';
		if ( null !== $refusal && 'modula_items_move_forbidden' !== $refusal->get_error_code() ) {
			$note = $refusal->get_error_message();
		}
		return array(
			'canMoveItems' => null === $refusal,
			'moveNote'     => $note,
			// The page says the limit before a selection past it is sent.
			'moveLimit'    => Gallery_Item_Move::LIMIT,
		);
	}

	/**
	 * POST /listing/{id}/items/move: the pane's selected items to another
	 * gallery. The operation checks both galleries and the items.
	 *
	 * @param \WP_REST_Request $request `id` (source), `target`, `items` (`[{ position, id }]`).
	 * @return \WP_REST_Response|\WP_Error `{ moved, kept, undo, target: { id, title } }`.
	 */
	public static function move_gallery_items( $request ) {
		$result = Gallery_Item_Move::move( (int) $request['id'], (int) $request['target'], $request['items'], wp_get_current_user() );
		return is_wp_error( $result ) ? $result : rest_ensure_response( $result );
	}

	/**
	 * GET /listing/{id}/items/move-targets: "Move to gallery" choices.
	 *
	 * @param \WP_REST_Request $request `id` (source), `search`.
	 * @return \WP_REST_Response `{ targets: [{ id, title }] }`.
	 */
	public static function get_gallery_item_move_targets( $request ) {
		return rest_ensure_response(
			array(
				'targets' => Gallery_Item_Move::targets( (int) $request['id'], (string) $request['search'], wp_get_current_user() ),
			)
		);
	}

	/**
	 * POST /listing/items/move-undo: put a move back.
	 *
	 * @param \WP_REST_Request $request `token`.
	 * @return \WP_REST_Response|\WP_Error `{ restored }`.
	 */
	public static function undo_gallery_item_move( $request ) {
		$result = Gallery_Item_Move::undo( $request['token'], wp_get_current_user() );
		return is_wp_error( $result ) ? $result : rest_ensure_response( $result );
	}

	/**
	 * POST /listing/{id}/items/remove: the pane's selected items out of the
	 * gallery. The operation checks the gallery and the items.
	 *
	 * @param \WP_REST_Request $request `id`, `items` (`[{ position, id }]`).
	 * @return \WP_REST_Response|\WP_Error `{ removed, undo }`.
	 */
	public static function remove_gallery_items( $request ) {
		$result = Gallery_Item_Move::remove( (int) $request['id'], $request['items'], wp_get_current_user() );
		return is_wp_error( $result ) ? $result : rest_ensure_response( $result );
	}

	/**
	 * POST /listing/items/remove-undo: put a removal back.
	 *
	 * @param \WP_REST_Request $request `token`.
	 * @return \WP_REST_Response|\WP_Error `{ restored }`.
	 */
	public static function undo_gallery_item_removal( $request ) {
		$result = Gallery_Item_Move::undo_removal( $request['token'], wp_get_current_user() );
		return is_wp_error( $result ) ? $result : rest_ensure_response( $result );
	}

	/**
	 * A gallery whose photos pane the user may open: live, and one the user
	 * may edit, the row preview's rule (check_preview_access()). A pane shows
	 * names, block text and shortcodes, as the preview does, so a draft or a
	 * password-protected gallery of another author stays closed to an
	 * author. A private gallery the user may not read is never one they may
	 * edit.
	 *
	 * @param int $id Post ID.
	 * @return \WP_Post|null
	 */
	private static function listed_gallery( $id ) {
		$post            = $id > 0 ? get_post( $id ) : null;
		$is_live_gallery = $post && 'modula-gallery' === $post->post_type && in_array( $post->post_status, self::LIVE_STATUSES, true );
		if ( ! $is_live_gallery ) {
			return null;
		}
		$readable = 'private' !== $post->post_status || current_user_can( 'read_post', $id );
		return $readable && current_user_can( 'edit_post', $id ) ? $post : null;
	}

	/**
	 * Item count line: each kind present, joined with " · " ("12 photos · 3 blocks").
	 *
	 * @param array{images: int, videos: int, blocks?: int, shortcodes?: int, galleries: int, total: int} $counts Item counts.
	 * @return string
	 */
	private static function format_gallery_items_label( $counts ) {
		$parts = array();
		foreach ( array( 'images', 'videos', 'blocks', 'shortcodes' ) as $key ) {
			$count = isset( $counts[ $key ] ) ? (int) $counts[ $key ] : 0;
			if ( $count > 0 ) {
				$parts[] = self::item_count_label( $key, $count );
			}
		}
		if ( $parts ) {
			return implode( ' · ', $parts );
		}

		$total = (int) $counts['total'];
		return sprintf(
			/* translators: %d: item count */
			_n( '%d item', '%d items', $total, 'modula-best-grid-gallery' ),
			$total
		);
	}

	/**
	 * @param string $key   Item count key: images, videos, blocks or shortcodes.
	 * @param int    $count Items of that kind.
	 * @return string
	 */
	private static function item_count_label( $key, $count ) {
		switch ( $key ) {
			case 'videos':
				/* translators: %d: video count */
				$format = _n( '%d video', '%d videos', $count, 'modula-best-grid-gallery' );
				break;
			case 'blocks':
				/* translators: %d: content block count */
				$format = _n( '%d block', '%d blocks', $count, 'modula-best-grid-gallery' );
				break;
			case 'shortcodes':
				/* translators: %d: shortcode item count */
				$format = _n( '%d shortcode', '%d shortcodes', $count, 'modula-best-grid-gallery' );
				break;
			default:
				/* translators: %d: photo count */
				$format = _n( '%d photo', '%d photos', $count, 'modula-best-grid-gallery' );
		}
		return sprintf( $format, $count );
	}

	/**
	 * @param int $gallery_id Gallery ID.
	 * @param int $limit      Max items.
	 * @return array<int, array{thumbnailUrl: string, kind: string}>
	 */
	private static function get_gallery_preview_items( $gallery_id, $limit = 8 ) {
		$limit  = max( 1, (int) $limit );
		$items  = array();
		$images = self::get_gallery_images_catalog( $gallery_id );
		if ( empty( $images ) ) {
			return $items;
		}

		foreach ( $images as $row ) {
			if ( count( $items ) >= $limit ) {
				break;
			}
			if ( ! is_array( $row ) || ! isset( $row['id'] ) ) {
				continue;
			}

			$id_raw = (string) $row['id'];
			$kind   = 0 === strpos( $id_raw, 'video_' ) ? 'video' : 'image';
			$url    = Listing_Gallery_Items::thumbnail_url( $row );

			if ( '' === $url ) {
				continue;
			}

			$items[] = array(
				'thumbnailUrl' => $url,
				'kind'         => $kind,
			);
		}

		return $items;
	}

	/**
	 * Listing row cover for a gallery: its first item with a thumbnail, else a
	 * miniature of its layout when it has content blocks.
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return array{url: string, isVideo: bool, miniature: array<string, mixed>|null}
	 */
	private static function get_gallery_cover( $gallery_id ) {
		$first = self::get_gallery_preview_items( $gallery_id, 1 );
		if ( ! $first ) {
			return array(
				'url'       => '',
				'isVideo'   => false,
				'miniature' => self::get_gallery_miniature( $gallery_id ),
			);
		}
		return array(
			'url'       => $first[0]['thumbnailUrl'],
			'isVideo'   => 'video' === $first[0]['kind'],
			'miniature' => null,
		);
	}

	/**
	 * Drawing data for a gallery's layout miniature (see Listing_Gallery_Miniature).
	 *
	 * Reads the stored settings without the filter-list repair: the listing must not write.
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return array<string, mixed>|null Null when the gallery has no content block.
	 */
	private static function get_gallery_miniature( $gallery_id ) {
		$catalog = self::get_gallery_images_catalog( $gallery_id );
		if ( ! Listing_Gallery_Miniature::has_content_block( $catalog ) ) {
			return null;
		}

		$settings   = class_exists( '\Modula\V2\Meta_Sync', false )
			? \Modula\V2\Meta_Sync::get_settings_v2( $gallery_id, false )
			: array();
		$placements = isset( $settings['freeform']['placements'] )
			? $settings['freeform']['placements']
			: get_post_meta( $gallery_id, \Modula\V2\Freeform_Catalog::PLACEMENTS_META_KEY, true );

		return Listing_Gallery_Miniature::build(
			$catalog,
			self::gallery_type_slug( $gallery_id ),
			is_array( $placements ) ? $placements : array(),
			isset( $settings['layout']['gridType'] ) ? $settings['layout']['gridType'] : ''
		);
	}

	/**
	 * Duplicate a listing row via the existing gallery duplicator.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function duplicate_row( $request ) {
		$id   = (int) $request['id'];
		$type = (string) $request->get_param( 'type' );
		if ( '' === $type ) {
			$type = 'gallery';
		}

		if ( ! in_array( $type, array( 'gallery', 'album' ), true ) ) {
			return new \WP_Error(
				'rest_not_found',
				__( 'Unsupported listing row type.', 'modula-best-grid-gallery' ),
				array( 'status' => 404 )
			);
		}

		if ( 'album' === $type && ! post_type_exists( 'modula-album' ) ) {
			return new \WP_Error(
				'rest_not_found',
				__( 'Album duplicates are not available.', 'modula-best-grid-gallery' ),
				array( 'status' => 404 )
			);
		}

		$expected_post_type = self::post_type_for_row_type( $type );
		$post               = get_post( $id );
		if ( ! $post || $expected_post_type !== $post->post_type ) {
			return new \WP_Error(
				'rest_not_found',
				__( 'Listing row not found.', 'modula-best-grid-gallery' ),
				array( 'status' => 404 )
			);
		}

		if ( ! function_exists( 'modula_duplicate_gallery_create_duplicate' ) ) {
			$functions = MODULA_PATH . 'includes/features/duplicator/modula-duplicator-functions.php';
			if ( file_exists( $functions ) ) {
				require_once $functions;
			}
		}
		if ( ! function_exists( 'modula_duplicate_gallery_create_duplicate' ) ) {
			return new \WP_Error(
				'rest_duplicate_unavailable',
				__( 'Gallery duplicator is not available.', 'modula-best-grid-gallery' ),
				array( 'status' => 500 )
			);
		}

		// A copy starts as a draft, like the Beta copies, so it is not live before it is edited.
		$new_id = modula_duplicate_gallery_create_duplicate( $post, 'draft' );
		if ( ! $new_id || is_wp_error( $new_id ) ) {
			return new \WP_Error(
				'rest_duplicate_failed',
				__( 'Could not duplicate listing row.', 'modula-best-grid-gallery' ),
				array( 'status' => 500 )
			);
		}

		delete_transient( 'modula_v2_listing_totals' );
		delete_transient( 'modula_v2_listing_status_counts' );

		$edit_url = get_edit_post_link( (int) $new_id, 'raw' );

		return rest_ensure_response(
			array(
				'id'      => (int) $new_id,
				'editUrl' => $edit_url ? $edit_url : '',
			)
		);
	}

	/**
	 * GET the content page listing: one page of rows plus the counts its toolbar and column filters show.
	 *
	 * Beside `rows`, `pagination`, `totals` and `statusCounts` (unchanged), the response carries
	 * `segmentCounts` (All / Published / Drafts / Trash for the current section, search and product
	 * type filter), `productTypes` (the types present for the current section, search and status,
	 * with counts; see collect_listing_facets()) and `sectionCounts` (the content section tabs'
	 * counts; see get_section_counts()).
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public static function get_listing( $request ) {
		$page          = max( 1, (int) $request->get_param( 'page' ) );
		$per_page      = min( 100, max( 1, (int) $request->get_param( 'per_page' ) ) );
		$orderby       = (string) $request->get_param( 'orderby' );
		$order         = strtolower( (string) $request->get_param( 'order' ) ) === 'asc' ? 'ASC' : 'DESC';
		$filters       = self::listing_filters_from_request( $request );
		$folder        = self::resolve_folder_filter( $filters['folder'] );
		$album         = self::resolve_album_filter( $filters['album'] );
		$member_filter = self::member_filter( array( $folder, $album ) );
		if ( null !== $member_filter ) {
			$filters['member_filter'] = $member_filter;
		}

		$sections   = self::SECTION_POST_TYPES;
		$listable   = self::listable_post_types();
		$post_types = array_values(
			array_intersect(
				self::requested_post_types( $filters['row_type'] ),
				$sections[ $filters['section'] ],
				$listable,
				// A folder or Unfiled holds galleries only, also on the All section;
				// an album holds albums too.
				self::is_found_filter( $folder ) ? $sections['galleries'] : $sections['all']
			)
		);
		// The breadcrumb and "not found" answer; the ids stay server side.
		$server_side     = array(
			'gallery_ids'          => true,
			'album_ids'            => true,
			'excluded_gallery_ids' => true,
		);
		$folder_response = null === $folder ? null : array_diff_key( $folder, $server_side );
		$album_response  = null === $album ? null : array_diff_key( $album, $server_side );
		if ( ! $post_types ) {
			return rest_ensure_response(
				array(
					'rows'          => array(),
					'pagination'    => array(
						'total'   => 0,
						'pages'   => 0,
						'page'    => $page,
						'perPage' => $per_page,
					),
					'totals'        => self::get_listing_totals( $listable ),
					'statusCounts'  => self::get_listing_status_counts( $listable ),
					'segmentCounts' => array_fill_keys( array_keys( self::SEGMENT_STATUSES ), 0 ),
					'productTypes'  => array(),
					'sectionCounts' => self::get_section_counts( $listable ),
					'folder'        => $folder_response,
					'album'         => $album_response,
				)
			);
		}

		if ( ! in_array( $orderby, array( 'date', 'title', 'modified' ), true ) ) {
			$orderby = 'modified';
		}

		$section_counts = self::get_section_counts( $listable );
		$facets         = self::collect_listing_facets( $post_types, $filters );
		$query_args     = array(
			'post_type'              => $post_types,
			'post_status'            => $filters['statuses'],
			'posts_per_page'         => $per_page,
			'paged'                  => $page,
			'orderby'                => $orderby,
			'order'                  => $order,
			'ignore_sticky_posts'    => true,
			'no_found_rows'          => false,
			'update_post_meta_cache' => true,
			'update_post_term_cache' => false,
		);
		if ( $filters['product_types'] ) {
			// post__in with no IDs means "no restriction" to WP_Query; 0 matches nothing.
			$query_args['post__in'] = $facets['matching_ids'] ? $facets['matching_ids'] : array( 0 );
		}

		$query = self::run_listing_query( $query_args, $filters );

		return rest_ensure_response(
			array(
				'rows'          => self::build_listing_rows( $query->posts ),
				'pagination'    => array(
					'total'   => (int) $query->found_posts,
					'pages'   => (int) $query->max_num_pages,
					'page'    => $page,
					'perPage' => $per_page,
				),
				'totals'        => self::get_listing_totals( $listable ),
				'statusCounts'  => self::get_listing_status_counts( $listable ),
				'segmentCounts' => $facets['segment_counts'],
				'productTypes'  => $facets['product_types'],
				'sectionCounts' => $section_counts,
				'folder'        => $folder_response,
				'album'         => $album_response,
			)
		);
	}

	/**
	 * A listing page's rows. The media folder members of the bound galleries
	 * on the page are read once for all of them.
	 *
	 * @param \WP_Post[] $posts The page's galleries and albums.
	 * @return array<int, array<string, mixed>>
	 */
	private static function build_listing_rows( array $posts ) {
		$in_album_map = post_type_exists( 'modula-album' ) ? array_flip( self::get_gallery_ids_in_albums() ) : array();
		$gallery_ids  = array();
		foreach ( $posts as $post ) {
			if ( 'modula-album' !== $post->post_type ) {
				$gallery_ids[] = (int) $post->ID;
			}
		}

		return Listing_Gallery_Items::with_batch(
			$gallery_ids,
			static function () use ( $posts, $in_album_map ) {
				$rows = array();
				foreach ( $posts as $post ) {
					$rows[] = 'modula-album' === $post->post_type
						? self::build_album_row( $post )
						: self::build_gallery_row( $post, isset( $in_album_map[ (int) $post->ID ] ) );
				}
				return $rows;
			}
		);
	}

	/**
	 * REST `validate_callback` of the `/listing` `folder` param: All, Unfiled
	 * or a positive folder id. Anything else is rejected, never read as All.
	 *
	 * @param mixed $value Raw param.
	 * @return true|\WP_Error
	 */
	public static function validate_folder_param( $value ) {
		if ( '' === $value || ( is_string( $value ) && preg_match( self::FOLDER_PARAM_PATTERN, $value ) ) ) {
			return true;
		}
		return new \WP_Error(
			'rest_invalid_param',
			__( 'Invalid gallery folder.', 'modula-best-grid-gallery' ),
			array( 'status' => 400 )
		);
	}

	/**
	 * The folder view a listing request filters by, for the sections the filter narrows.
	 *
	 * @param mixed  $value   Validated `folder` param.
	 * @param string $section Normalized section.
	 * @return int|string|null Folder id, Unfiled, or null for no filter (All, missing, or a section that ignores it).
	 */
	private static function folder_view_from_request( $value, $section ) {
		if ( ! self::section_takes_filter( $section, 'folder' ) || ! is_string( $value ) || ! preg_match( self::FOLDER_PARAM_PATTERN, $value ) ) {
			return null;
		}
		if ( self::FOLDER_VIEW_ALL === $value ) {
			return null;
		}
		return self::FOLDER_VIEW_UNFILED === $value ? $value : (int) $value;
	}

	/**
	 * Ask the gallery folders module which galleries a folder view keeps: one
	 * call to the library per request.
	 *
	 * @param int|string|null $view Folder id, Unfiled, or null for no filter.
	 * @return array{view: int|string, found: bool, name: string, ancestors: array, gallery_ids: int[]|null, excluded_gallery_ids: int[]}|null
	 *         Null without a filter; not found when wpchill-folders is not loaded.
	 */
	private static function resolve_folder_filter( $view ) {
		if ( null === $view ) {
			return null;
		}
		// Loaded with wpchill-folders (see modula_register_wpchill_folders_hosts()).
		if ( ! class_exists( Gallery_Folder_Listing::class, false ) ) {
			return array(
				'view'                 => $view,
				'found'                => false,
				'name'                 => '',
				'ancestors'            => array(),
				'gallery_ids'          => null,
				'excluded_gallery_ids' => array(),
			);
		}
		return Gallery_Folder_Listing::filter( $view );
	}

	/**
	 * REST `validate_callback` of the `/listing` `album` param: a positive
	 * album id. Anything else is rejected, never read as no filter.
	 *
	 * @param mixed $value Raw param.
	 * @return true|\WP_Error
	 */
	public static function validate_album_param( $value ) {
		if ( '' === $value || ( is_string( $value ) && preg_match( self::ALBUM_PARAM_PATTERN, $value ) ) ) {
			return true;
		}
		return new \WP_Error(
			'rest_invalid_param',
			__( 'Invalid album.', 'modula-best-grid-gallery' ),
			array( 'status' => 400 )
		);
	}

	/**
	 * The album a listing request filters by, for the sections the filter narrows.
	 *
	 * @param mixed  $value   Validated `album` param.
	 * @param string $section Normalized section.
	 * @return int|null Album id, or null for no filter (missing, or a section that ignores it).
	 */
	private static function album_id_from_request( $value, $section ) {
		$applies = self::section_takes_filter( $section, 'album' ) && is_string( $value ) && preg_match( self::ALBUM_PARAM_PATTERN, $value );
		return $applies ? (int) $value : null;
	}

	/**
	 * @param string $section Normalized section.
	 * @param string $filter  `folder` or `album`.
	 * @return bool Whether the sidebar filter narrows that section's rows.
	 */
	private static function section_takes_filter( $section, $filter ) {
		return isset( self::SECTION_SIDEBAR_FILTERS[ $section ] ) && in_array( $filter, self::SECTION_SIDEBAR_FILTERS[ $section ], true );
	}

	/**
	 * Ask the albums owner what an album holds: one call per request.
	 *
	 * @param int|null $album_id Album id, or null for no filter.
	 * @return array{id: int, found: bool, name: string, holdsAlbums: bool, holdsGalleries: bool, gallery_ids: int[]|null, album_ids: int[]}|null
	 *         Null without a filter; not found when nobody answers for the album.
	 */
	private static function resolve_album_filter( $album_id ) {
		if ( null === $album_id ) {
			return null;
		}

		$answer      = apply_filters( self::ALBUM_FILTER_HOOK, null, $album_id, wp_get_current_user() );
		$is_found    = is_array( $answer ) && isset( $answer['name'], $answer['gallery_ids'] ) && is_array( $answer['gallery_ids'] );
		$album_ids   = $is_found && isset( $answer['album_ids'] ) && is_array( $answer['album_ids'] )
			? array_values( array_map( 'intval', $answer['album_ids'] ) )
			: array();
		$gallery_ids = $is_found ? array_values( array_map( 'intval', $answer['gallery_ids'] ) ) : null;
		return array(
			'id'             => $album_id,
			'found'          => $is_found,
			'name'           => $is_found ? (string) $answer['name'] : '',
			// Tell the Galleries and Albums sections' empty album, which holds
			// the other kind, apart from an empty album.
			'holdsAlbums'    => array() !== $album_ids,
			'holdsGalleries' => null !== $gallery_ids && array() !== $gallery_ids,
			'gallery_ids'    => $gallery_ids,
			'album_ids'      => $album_ids,
		);
	}

	/**
	 * Whether a resolved folder or album filter applies (it was asked for and found).
	 *
	 * @param array|null $filter Resolved filter, or null when absent.
	 * @return bool
	 */
	private static function is_found_filter( $filter ) {
		return null !== $filter && $filter['found'];
	}

	/**
	 * The rows every found filter keeps: a folder and an album together keep
	 * the members of both, so neither widens the other. Unfiled keeps every
	 * gallery but the filed ones, so it leaves them out instead of naming
	 * every unfiled gallery.
	 *
	 * @param array<int, array|null> $filters Resolved folder and album filters (null when absent).
	 * @return array{in: int[]|null, not_in: int[]}|null Rows kept (null: no such limit) and
	 *         left out; null when no filter applies.
	 */
	private static function member_filter( array $filters ) {
		$member_filter = null;
		foreach ( $filters as $filter ) {
			if ( ! self::is_found_filter( $filter ) ) {
				continue;
			}
			$in            = self::kept_member_ids( $filter );
			$not_in        = isset( $filter['excluded_gallery_ids'] ) ? $filter['excluded_gallery_ids'] : array();
			$member_filter = null === $member_filter
				? array(
					'in'     => $in,
					'not_in' => $not_in,
				)
				: array(
					'in'     => self::intersect_ids( $member_filter['in'], $in ),
					'not_in' => array_values( array_unique( array_merge( $member_filter['not_in'], $not_in ) ) ),
				);
		}
		return $member_filter;
	}

	/**
	 * The rows one found filter keeps: a folder's galleries, or an album's
	 * direct members (galleries and albums).
	 *
	 * @param array $filter Resolved, found folder or album filter.
	 * @return int[]|null Null for no such limit (Unfiled).
	 */
	private static function kept_member_ids( array $filter ) {
		if ( ! isset( $filter['gallery_ids'] ) ) {
			return null;
		}
		$album_ids = isset( $filter['album_ids'] ) ? $filter['album_ids'] : array();
		return array_values( array_unique( array_merge( $filter['gallery_ids'], $album_ids ) ) );
	}

	/**
	 * The ids two limits both keep.
	 *
	 * @param int[]|null $ids   Ids kept, or null for no limit.
	 * @param int[]|null $other Ids kept, or null for no limit.
	 * @return int[]|null The ids both keep; null when neither limits.
	 */
	private static function intersect_ids( $ids, $other ) {
		if ( null === $ids || null === $other ) {
			return null === $ids ? $other : $ids;
		}
		return array_values( array_intersect( $ids, $other ) );
	}

	/**
	 * Non-trash rows per content section, for the section tabs. They ignore the
	 * search, status and type filter, so the tabs keep their counts while the list
	 * is narrowed. A section whose post type the user cannot list counts 0.
	 *
	 * @param string[] $listable Post types the current user can list.
	 * @return array{all: int, galleries: int, albums: int, proofing: int}
	 */
	private static function get_section_counts( $listable ) {
		// PHP 5.6 cannot index a class constant directly.
		$sections  = self::SECTION_POST_TYPES;
		$galleries = array_values( array_intersect( $sections['galleries'], $listable ) );
		$albums    = array_values( array_intersect( $sections['albums'], $listable ) );
		$counts    = array(
			'galleries' => $galleries ? self::get_listing_totals( $galleries )['rows'] : 0,
			'albums'    => $albums ? self::get_listing_totals( $albums )['rows'] : 0,
			'proofing'  => self::count_proofing_rows( array_values( array_intersect( $sections['proofing'], $listable ) ) ),
		);

		return array( 'all' => $counts['galleries'] + $counts['albums'] ) + $counts;
	}

	/**
	 * Non-trash rows with Image Proofing on (the has-proofing clause). Not
	 * cached: proofing is a settings change, which clears no listing transient.
	 *
	 * @param string[] $post_types Proofing post types the user can list.
	 * @return int
	 */
	private static function count_proofing_rows( $post_types ) {
		if ( ! $post_types ) {
			return 0;
		}
		$query = self::run_listing_query(
			array(
				'post_type'              => $post_types,
				'post_status'            => self::LIVE_STATUSES,
				'posts_per_page'         => 1,
				'fields'                 => 'ids',
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
			),
			array(
				'search'       => '',
				'has_proofing' => true,
				'has_password' => false,
				'has_videos'   => false,
			)
		);

		return (int) $query->found_posts;
	}

	/**
	 * Normalize the listing request's filter parameters once.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return array{search: string, row_type: string, section: string, statuses: string[], product_types: string[], has_proofing: bool, has_password: bool, has_videos: bool, folder: int|string|null, album: int|null}
	 *         get_listing() adds `member_filter` (see member_filter()) when a gallery folder or album filter applies.
	 */
	private static function listing_filters_from_request( $request ) {
		$section = (string) $request->get_param( 'section' );
		if ( ! array_key_exists( $section, self::SECTION_POST_TYPES ) ) {
			$section = 'all';
		}

		return array(
			'search'        => (string) $request->get_param( 'search' ),
			'row_type'      => (string) $request->get_param( 'type' ),
			'section'       => $section,
			'statuses'      => self::resolve_post_status( (string) $request->get_param( 'status' ) ),
			'product_types' => self::sanitize_product_type_keys( $request->get_param( 'productType' ) ),
			'has_proofing'  => 'proofing' === $section || rest_sanitize_boolean( $request->get_param( 'hasProofing' ) ),
			'has_password'  => rest_sanitize_boolean( $request->get_param( 'hasPassword' ) ),
			'has_videos'    => rest_sanitize_boolean( $request->get_param( 'hasVideos' ) ),
			'folder'        => self::folder_view_from_request( $request->get_param( 'folder' ), $section ),
			'album'         => self::album_id_from_request( $request->get_param( 'album' ), $section ),
		);
	}

	/**
	 * Product type keys from a request or saved view; malformed keys are dropped.
	 *
	 * @param mixed $keys List of keys (or a comma-separated string).
	 * @return string[]
	 */
	private static function sanitize_product_type_keys( $keys ) {
		if ( is_string( $keys ) ) {
			$keys = explode( ',', $keys );
		}
		if ( ! is_array( $keys ) ) {
			return array();
		}

		$clean = array();
		foreach ( $keys as $key ) {
			if ( is_string( $key ) && preg_match( self::PRODUCT_TYPE_KEY_PATTERN, $key ) ) {
				$clean[] = $key;
			}
		}
		return array_values( array_unique( $clean ) );
	}

	/**
	 * Counts over every row the current section, search and flags match, in any status.
	 *
	 * - `segment_counts`: rows per status segment, narrowed by the product type filter.
	 * - `product_types`: the types present among rows in the requested statuses, with counts
	 *   (list of {key, rowType, slug, label, count}, by label). Rows without a stored type are left out.
	 * - `matching_ids`: rows in the requested statuses and product types (used only with a type filter).
	 *
	 * @param string[]             $post_types Post types to list.
	 * @param array<string, mixed> $filters    From listing_filters_from_request().
	 * @return array{segment_counts: array<string, int>, product_types: array<int, array<string, mixed>>, matching_ids: int[]}
	 */
	private static function collect_listing_facets( $post_types, $filters ) {
		$query = self::run_listing_query(
			array(
				'post_type'              => $post_types,
				'post_status'            => array_merge( self::LIVE_STATUSES, array( 'trash' ) ),
				'posts_per_page'         => -1,
				'ignore_sticky_posts'    => true,
				'no_found_rows'          => true,
				'update_post_meta_cache' => true,
				'update_post_term_cache' => false,
			),
			$filters
		);

		$segment_counts = array_fill_keys( array_keys( self::SEGMENT_STATUSES ), 0 );
		$type_counts    = array();
		$matching_ids   = array();
		foreach ( $query->posts as $post ) {
			$key       = self::product_type_key( $post );
			$in_status = in_array( $post->post_status, $filters['statuses'], true );
			$in_type   = ! $filters['product_types'] || in_array( $key, $filters['product_types'], true );

			if ( $in_type ) {
				self::count_segments( $segment_counts, $post->post_status );
			}
			if ( $in_status && '' !== $key ) {
				$type_counts[ $key ] = isset( $type_counts[ $key ] ) ? $type_counts[ $key ] + 1 : 1;
			}
			if ( $in_status && $in_type ) {
				$matching_ids[] = (int) $post->ID;
			}
		}

		return array(
			'segment_counts' => $segment_counts,
			'product_types'  => self::product_type_facets( $type_counts ),
			'matching_ids'   => $matching_ids,
		);
	}

	/**
	 * Add one row to every status segment its status belongs to.
	 *
	 * @param array<string, int> $segment_counts Counts by segment, updated in place.
	 * @param string             $status         Row post status.
	 * @return void
	 */
	private static function count_segments( &$segment_counts, $status ) {
		foreach ( self::SEGMENT_STATUSES as $segment => $statuses ) {
			if ( in_array( $status, $statuses, true ) ) {
				++$segment_counts[ $segment ];
			}
		}
	}

	/**
	 * @param array<string, int> $type_counts Row count by product type key.
	 * @return array<int, array{key: string, rowType: string, slug: string, label: string, count: int}>
	 */
	private static function product_type_facets( $type_counts ) {
		$facets = array();
		foreach ( $type_counts as $key => $count ) {
			list( $row_type, $slug ) = explode( ':', $key, 2 );

			$facets[] = array(
				'key'     => $key,
				'rowType' => $row_type,
				'slug'    => $slug,
				'label'   => 'album' === $row_type ? self::album_type_label( $slug ) : self::gallery_type_label( $slug ),
				'count'   => $count,
			);
		}
		usort(
			$facets,
			static function ( $a, $b ) {
				$by_label = strnatcasecmp( $a['label'], $b['label'] );
				return 0 !== $by_label ? $by_label : strcmp( $a['key'], $b['key'] );
			}
		);
		return $facets;
	}

	/**
	 * Run a listing WP_Query with the request's search and flag filters applied.
	 *
	 * The flag and ID-search clauses are query filters; they are added for this query only.
	 *
	 * @param array<string, mixed> $query_args Base query args (post types, statuses, paging, order).
	 * @param array<string, mixed> $filters    From listing_filters_from_request().
	 * @return \WP_Query
	 */
	private static function run_listing_query( $query_args, $filters ) {
		// Others' private posts only for a user who may read them, as
		// WordPress's own post lists show them: with explicit statuses
		// WP_Query would list every private post.
		$query_args['perm'] = 'readable';
		$search             = $filters['search'];
		if ( '' !== $search ) {
			$query_args['s'] = $search;
			if ( ctype_digit( $search ) && (int) $search > 0 ) {
				$query_args['modula_listing_id_or'] = (int) $search;
			}
		}
		if ( $filters['has_videos'] ) {
			$query_args['meta_query'][] = array(
				'key'     => 'modula-images',
				'value'   => 'video_',
				'compare' => 'LIKE',
			);
		}
		if ( $filters['has_password'] ) {
			$query_args['modula_listing_has_password'] = true;
		}
		if ( $filters['has_proofing'] ) {
			$query_args['modula_listing_has_proofing'] = true;
		}
		if ( isset( $filters['member_filter'] ) ) {
			$query_args = self::with_member_filter( $query_args, $filters['member_filter'] );
		}

		// Each callback checks its own query var, so other queries pass through untouched.
		add_filter( 'posts_search', array( __CLASS__, 'filter_posts_search_id_or' ), 10, 2 );
		add_filter( 'posts_where', array( __CLASS__, 'filter_posts_where_has_password' ), 10, 2 );
		add_filter( 'posts_clauses', array( __CLASS__, 'filter_posts_clauses_has_proofing' ), 10, 2 );
		try {
			return new \WP_Query( $query_args );
		} finally {
			remove_filter( 'posts_search', array( __CLASS__, 'filter_posts_search_id_or' ), 10 );
			remove_filter( 'posts_where', array( __CLASS__, 'filter_posts_where_has_password' ), 10 );
			remove_filter( 'posts_clauses', array( __CLASS__, 'filter_posts_clauses_has_proofing' ), 10 );
		}
	}

	/**
	 * Narrow listing query args to a folder's galleries or an album's members.
	 *
	 * @param array<string, mixed>                 $query_args    Query args, maybe with a `post__in` already.
	 * @param array{in: int[]|null, not_in: int[]} $member_filter From member_filter().
	 * @return array<string, mixed>
	 */
	private static function with_member_filter( array $query_args, array $member_filter ) {
		$in = self::intersect_ids( isset( $query_args['post__in'] ) ? $query_args['post__in'] : null, $member_filter['in'] );
		if ( null === $in ) {
			if ( $member_filter['not_in'] ) {
				$query_args['post__not_in'] = $member_filter['not_in'];
			}
			return $query_args;
		}

		// WP_Query ignores post__not_in beside post__in, so the excluded ids are taken out here.
		$in = array_diff( $in, $member_filter['not_in'] );
		// post__in with no IDs means "no restriction" to WP_Query; 0 matches nothing.
		$query_args['post__in'] = $in ? array_values( $in ) : array( 0 );
		return $query_args;
	}

	/**
	 * Post types a listing `type` filter asks for, before capability filtering.
	 *
	 * @param string $row_type Request `type`: gallery, album, or anything else for the mixed listing.
	 * @return string[]
	 */
	private static function requested_post_types( $row_type ) {
		if ( 'album' === $row_type || 'gallery' === $row_type ) {
			return array( self::post_type_for_row_type( $row_type ) );
		}
		return array( 'modula-gallery', 'modula-album' );
	}

	/**
	 * GET persisted gallery listing view for the current user.
	 *
	 * @return \WP_REST_Response
	 */
	public static function get_listing_view() {
		return rest_ensure_response( self::saved_listing_view() );
	}

	/**
	 * The current user's saved listing view, as data: what PHP callers read
	 * (the REST callback above answers a response object).
	 *
	 * @return array The sanitized view; empty when nothing is saved.
	 */
	public static function saved_listing_view() {
		$stored = get_user_meta( get_current_user_id(), self::VIEW_META_KEY, true );
		return self::sanitize_persisted_view( is_array( $stored ) ? $stored : array() );
	}

	/**
	 * PUT persisted gallery listing view for the current user.
	 *
	 * Older fields are sanitized (unknown values dropped); the folders sidebar
	 * fields are new and strict: an invalid one rejects the request, so a
	 * client bug never saves a view the page cannot restore.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function update_listing_view( $request ) {
		$params              = $request->get_json_params();
		$params              = is_array( $params ) ? $params : array();
		$folder_fields_valid = ( ! array_key_exists( 'foldersOpen', $params ) || is_bool( $params['foldersOpen'] ) )
			&& ( ! array_key_exists( 'folderView', $params ) || null !== self::saved_folder_view( $params['folderView'] ) );
		if ( ! $folder_fields_valid ) {
			return new \WP_Error(
				'rest_invalid_param',
				__( 'Invalid folders sidebar state.', 'modula-best-grid-gallery' ),
				array( 'status' => 400 )
			);
		}

		$sanitized = self::sanitize_persisted_view( $params );
		update_user_meta( get_current_user_id(), self::VIEW_META_KEY, $sanitized );
		return rest_ensure_response( $sanitized );
	}

	/**
	 * @param array<string, mixed> $view Raw view payload.
	 * @return array<string, mixed>
	 */
	private static function sanitize_persisted_view( $view ) {
		$clean = array();

		if ( isset( $view['type'] ) && in_array( $view['type'], array( 'table', 'grid' ), true ) ) {
			$clean['type'] = $view['type'];
		}

		if ( isset( $view['fields'] ) && is_array( $view['fields'] ) ) {
			$clean['fields'] = array_values(
				array_filter(
					array_map( 'sanitize_key', $view['fields'] )
				)
			);
		}

		if ( isset( $view['sort'] ) && is_array( $view['sort'] ) ) {
			$field = isset( $view['sort']['field'] ) ? sanitize_key( $view['sort']['field'] ) : '';
			$dir   = isset( $view['sort']['direction'] ) ? strtolower( (string) $view['sort']['direction'] ) : 'desc';
			if ( in_array( $field, self::VIEW_SORT_FIELDS, true ) ) {
				$clean['sort'] = array(
					'field'     => $field,
					'direction' => 'asc' === $dir ? 'asc' : 'desc',
				);
			}
		}

		if ( isset( $view['perPage'] ) && in_array( (int) $view['perPage'], self::PER_PAGE_OPTIONS, true ) ) {
			$clean['perPage'] = (int) $view['perPage'];
		}

		if ( isset( $view['segment'] ) && is_string( $view['segment'] ) && array_key_exists( $view['segment'], self::SEGMENT_STATUSES ) ) {
			$clean['segment'] = $view['segment'];
		}

		if ( isset( $view['section'] ) && is_string( $view['section'] ) && self::is_available_section( $view['section'] ) ) {
			$clean['section'] = $view['section'];
		}

		if ( isset( $view['columnFilters'] ) && is_array( $view['columnFilters'] ) ) {
			$clean['columnFilters'] = self::sanitize_column_filters( $view['columnFilters'] );
		}

		if ( isset( $view['layout'] ) && is_array( $view['layout'] ) ) {
			$clean['layout'] = $view['layout'];
		}

		if ( ! empty( $view['titleField'] ) ) {
			$clean['titleField'] = sanitize_key( $view['titleField'] );
		}

		if ( ! empty( $view['mediaField'] ) ) {
			$clean['mediaField'] = sanitize_key( $view['mediaField'] );
		}

		if ( isset( $view['foldersOpen'] ) && is_bool( $view['foldersOpen'] ) ) {
			$clean['foldersOpen'] = $view['foldersOpen'];
		}

		$folder_view = isset( $view['folderView'] ) ? self::saved_folder_view( $view['folderView'] ) : null;
		if ( null !== $folder_view ) {
			$clean['folderView'] = $folder_view;
		}

		return $clean;
	}

	/**
	 * A saved folders sidebar view: All, Unfiled, a folder id (an int), an
	 * album row of the sidebar's Albums host section or a gallery row of its
	 * Galleries host section.
	 *
	 * @param mixed $value Raw `folderView`.
	 * @return int|string|null Normalized view, or null when invalid.
	 */
	private static function saved_folder_view( $value ) {
		if ( is_int( $value ) ) {
			$value = (string) $value;
		}
		if ( ! is_string( $value ) ) {
			return null;
		}
		if ( preg_match( self::FOLDER_PARAM_PATTERN, $value ) ) {
			return ctype_digit( $value ) ? (int) $value : $value;
		}
		return self::is_sidebar_post_view( $value ) ? $value : null;
	}

	/**
	 * Whether a view names a row of one of the sidebar's host sections whose
	 * rows are posts: an album of Albums, or a gallery of Galleries (ticket
	 * 12). The view format is the library's (`wpchill_folders_parse_host_view()`);
	 * the sections are Lite's (`ID`); the row is a post id.
	 *
	 * @param string $value View.
	 * @return bool False without the folders library, which loads the sections.
	 */
	private static function is_sidebar_post_view( $value ) {
		if ( ! function_exists( 'wpchill_folders_parse_host_view' ) ) {
			return false;
		}
		$row = wpchill_folders_parse_host_view( $value );
		// An album id and a gallery id have the album param's shape: a positive id.
		if ( null === $row || 1 !== preg_match( self::ALBUM_PARAM_PATTERN, $row['row'] ) ) {
			return false;
		}
		foreach ( array( Albums_Section::class, Galleries_Section::class ) as $section ) {
			if ( class_exists( $section, false ) && $section::ID === $row['section'] ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether a content section exists on this site (Albums only while the album CPT is registered).
	 *
	 * @param string $section Section id.
	 * @return bool
	 */
	private static function is_available_section( $section ) {
		if ( ! array_key_exists( $section, self::SECTION_POST_TYPES ) ) {
			return false;
		}
		return 'albums' !== $section || post_type_exists( 'modula-album' );
	}

	/**
	 * Saved Type and Status column filters; unknown filters and values are dropped.
	 *
	 * @param array<string, mixed> $filters Raw `columnFilters`.
	 * @return array{type?: string[], status?: string[]}
	 */
	private static function sanitize_column_filters( $filters ) {
		$clean = array();
		if ( isset( $filters['type'] ) ) {
			$clean['type'] = self::sanitize_product_type_keys( $filters['type'] );
		}
		if ( isset( $filters['status'] ) && is_array( $filters['status'] ) ) {
			$clean['status'] = array_values(
				array_unique( array_intersect( $filters['status'], self::COLUMN_FILTER_STATUSES ) )
			);
		}
		return $clean;
	}

	/**
	 * OR the search with "ID = n" when the search is a number (query var `modula_listing_id_or`).
	 *
	 * @param string    $search_sql Search SQL.
	 * @param \WP_Query $wp_query   Query.
	 * @return string
	 */
	public static function filter_posts_search_id_or( $search_sql, $wp_query ) {
		$id_search = (int) $wp_query->get( 'modula_listing_id_or' );
		if ( $id_search < 1 ) {
			return $search_sql;
		}
		global $wpdb;
		$id_clause = $wpdb->prepare( "{$wpdb->posts}.ID = %d", $id_search );
		if ( '' === trim( (string) $search_sql ) ) {
			return " AND ({$id_clause}) ";
		}
		$inner = preg_replace( '/^\s*AND\s+/i', '', (string) $search_sql, 1 );
		return " AND ( ({$id_clause}) OR ({$inner}) ) ";
	}

	/**
	 * @param string    $where   WHERE clause.
	 * @param \WP_Query $query   Query.
	 * @return string
	 */
	public static function filter_posts_where_has_password( $where, $query ) {
		if ( ! $query->get( 'modula_listing_has_password' ) ) {
			return $where;
		}
		global $wpdb;
		return $where . " AND {$wpdb->posts}.post_password != ''";
	}

	/**
	 * Keep galleries with Client proofing on in either settings meta (PROOFING_ON_STORED).
	 *
	 * @param array     $clauses Query clauses.
	 * @param \WP_Query $query   Query.
	 * @return array
	 */
	public static function filter_posts_clauses_has_proofing( $clauses, $query ) {
		if ( ! $query->get( 'modula_listing_has_proofing' ) ) {
			return $clauses;
		}
		global $wpdb;
		$proofing_on = array();
		foreach ( array_keys( self::PROOFING_ON_STORED ) as $index => $meta_key ) {
			$alias            = 'modula_proofing_' . $index;
			$clauses['join'] .= $wpdb->prepare( " LEFT JOIN {$wpdb->postmeta} AS %i ON ({$wpdb->posts}.ID = %i.post_id AND %i.meta_key = %s)", $alias, $alias, $alias, $meta_key );
			foreach ( self::PROOFING_ON_STORED[ $meta_key ] as $stored ) {
				$proofing_on[] = $wpdb->prepare( '%i.meta_value LIKE %s', $alias, '%' . $wpdb->esc_like( $stored ) . '%' );
			}
		}
		$clauses['where'] .= ' AND ( ' . implode( ' OR ', $proofing_on ) . ' )';
		return $clauses;
	}

	/**
	 * Statuses a listing request lists.
	 *
	 * `all` stands for every non-trash status; a comma-separated list (the Status column filter)
	 * narrows it. Empty or unknown input keeps the former default, Published.
	 *
	 * @param string $status Request status (single or comma-separated).
	 * @return string[]
	 */
	private static function resolve_post_status( $status ) {
		$parts = array_filter( array_map( 'sanitize_key', explode( ',', $status ) ) );
		if ( in_array( 'all', $parts, true ) ) {
			$parts = array_merge( $parts, self::LIVE_STATUSES );
		}
		$parts = array_values( array_unique( array_intersect( $parts, array_merge( self::LIVE_STATUSES, array( 'trash' ) ) ) ) );
		return $parts ? $parts : array( 'publish' );
	}

	/**
	 * Non-trash listing totals for the header, over the post types the user can list.
	 *
	 * The transient holds totals per registered listing type, so one cache entry
	 * serves users whose gallery and album capabilities differ.
	 *
	 * @param string[] $post_types Post types the current user can list.
	 * @return array{rows: int, items: int}
	 */
	private static function get_listing_totals( $post_types ) {
		$by_type = get_transient( 'modula_v2_listing_totals' );
		if ( ! self::has_counts_for_types( $by_type, $post_types ) ) {
			$by_type = self::count_listing_totals_by_type();
			set_transient( 'modula_v2_listing_totals', $by_type, 2 * MINUTE_IN_SECONDS );
		}

		$totals = array(
			'rows'  => 0,
			'items' => 0,
		);
		foreach ( $post_types as $post_type ) {
			$totals['rows']  += (int) $by_type[ $post_type ]['rows'];
			$totals['items'] += (int) $by_type[ $post_type ]['items'];
		}
		return $totals;
	}

	/**
	 * @return array<string, array{rows: int, items: int}> Totals keyed by post type.
	 */
	private static function count_listing_totals_by_type() {
		$live_statuses = array( 'publish', 'draft', 'private', 'pending', 'future' );
		$by_type       = array();
		foreach ( self::registered_listing_post_types() as $post_type ) {
			$ids = get_posts(
				array(
					'post_type'              => $post_type,
					'post_status'            => $live_statuses,
					'posts_per_page'         => -1,
					'fields'                 => 'ids',
					'no_found_rows'          => true,
					'update_post_meta_cache' => true,
					'update_post_term_cache' => false,
				)
			);
			// An ids query primes nothing; a gallery's count reads its post (is it
			// Beta?) and its meta, so both are read once here for every row.
			_prime_post_caches( $ids, false, true );
			$by_type[ $post_type ] = array(
				'rows'  => array_sum( self::count_posts_by_status( $post_type, $live_statuses ) ),
				'items' => 'modula-album' === $post_type ? self::count_albums_items( $ids ) : self::count_galleries_items( $ids ),
			);
		}
		return $by_type;
	}

	/**
	 * What these albums hold, together.
	 *
	 * @param int[] $album_ids Album IDs.
	 * @return int
	 */
	private static function count_albums_items( array $album_ids ) {
		$items = 0;
		foreach ( $album_ids as $album_id ) {
			$items += self::count_album_items( (int) $album_id )['total'];
		}
		return $items;
	}

	/**
	 * What these galleries show, together, as their rows count it. A bound
	 * gallery's folder images are counted without deriving its catalog, a
	 * bounded number of galleries at a time (Listing_Gallery_Items::total()).
	 *
	 * @param int[] $gallery_ids Gallery IDs.
	 * @return int
	 */
	private static function count_galleries_items( array $gallery_ids ) {
		return Listing_Gallery_Items::total( array_map( 'intval', $gallery_ids ) );
	}

	/**
	 * Row counts per status for the listing status filter menu, over the post types the user can list.
	 *
	 * @param string[] $post_types Post types the current user can list.
	 * @return array{publish: int, draft: int, private: int, trash: int, future: int}
	 */
	private static function get_listing_status_counts( $post_types ) {
		$statuses = array( 'publish', 'draft', 'private', 'trash', 'future' );
		$by_type  = get_transient( 'modula_v2_listing_status_counts' );
		if ( ! self::has_counts_for_types( $by_type, $post_types ) ) {
			$by_type = array();
			foreach ( self::registered_listing_post_types() as $post_type ) {
				$by_type[ $post_type ] = self::count_posts_by_status( $post_type, $statuses );
			}
			set_transient( 'modula_v2_listing_status_counts', $by_type, 2 * MINUTE_IN_SECONDS );
		}

		$counts = array_fill_keys( $statuses, 0 );
		foreach ( $post_types as $post_type ) {
			foreach ( $statuses as $status ) {
				$counts[ $status ] += (int) $by_type[ $post_type ][ $status ];
			}
		}
		return $counts;
	}

	/**
	 * Whether a cached per-type count map covers every requested type.
	 *
	 * Older caches held one flat total; they fail this check and are rebuilt.
	 *
	 * @param mixed    $by_type    Cached value.
	 * @param string[] $post_types Post types to read.
	 * @return bool
	 */
	private static function has_counts_for_types( $by_type, $post_types ) {
		if ( ! is_array( $by_type ) ) {
			return false;
		}
		foreach ( $post_types as $post_type ) {
			if ( ! isset( $by_type[ $post_type ] ) || ! is_array( $by_type[ $post_type ] ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * @return string[] Registered listing post types, regardless of the current user.
	 */
	private static function registered_listing_post_types() {
		return array_values( array_filter( array( 'modula-gallery', 'modula-album' ), 'post_type_exists' ) );
	}

	/**
	 * @param string   $post_type Post type.
	 * @param string[] $statuses  Statuses to count.
	 * @return array<string, int> Count per status.
	 */
	private static function count_posts_by_status( $post_type, $statuses ) {
		$post_counts = wp_count_posts( $post_type );
		$counts      = array();
		foreach ( $statuses as $status ) {
			$counts[ $status ] = isset( $post_counts->$status ) ? (int) $post_counts->$status : 0;
		}
		return $counts;
	}

	/**
	 * Gallery post IDs referenced by at least one album (non-trash albums).
	 *
	 * @return int[]
	 */
	private static function get_gallery_ids_in_albums() {
		$cached = get_transient( 'modula_v2_galleries_in_albums' );
		if ( is_array( $cached ) ) {
			return array_map( 'intval', $cached );
		}

		$gallery_ids = array();
		if ( ! post_type_exists( 'modula-album' ) ) {
			set_transient( 'modula_v2_galleries_in_albums', $gallery_ids, 2 * MINUTE_IN_SECONDS );
			return $gallery_ids;
		}

		$album_ids = get_posts(
			array(
				'post_type'              => 'modula-album',
				'post_status'            => array( 'publish', 'draft', 'private' ),
				'posts_per_page'         => -1,
				'fields'                 => 'ids',
				'no_found_rows'          => true,
				'update_post_meta_cache' => true,
				'update_post_term_cache' => false,
			)
		);

		foreach ( $album_ids as $album_id ) {
			$members = get_post_meta( (int) $album_id, 'modula-album-galleries', true );
			if ( ! is_array( $members ) ) {
				continue;
			}
			foreach ( $members as $member ) {
				if ( ! is_array( $member ) || empty( $member['id'] ) || ! is_numeric( $member['id'] ) ) {
					continue;
				}
				$item_type = ! empty( $member['itemType'] ) ? (string) $member['itemType'] : 'modula-gallery';
				if ( 'modula-album' === $item_type ) {
					continue;
				}
				$gallery_ids[ (int) $member['id'] ] = true;
			}
		}

		$result = array_map( 'intval', array_keys( $gallery_ids ) );
		set_transient( 'modula_v2_galleries_in_albums', $result, 2 * MINUTE_IN_SECONDS );

		return $result;
	}

	/**
	 * Listing row / preview title: authored text, not wptexturize HTML entities.
	 * Also the label of a gallery in the sidebar's Galleries section.
	 *
	 * @param \WP_Post $post Gallery or album post.
	 * @return string
	 */
	public static function listing_display_title( $post ) {
		$raw   = ( $post instanceof \WP_Post ) ? (string) $post->post_title : '';
		$title = html_entity_decode( $raw, ENT_QUOTES, 'UTF-8' );
		$title = trim( wp_strip_all_tags( $title ) );
		if ( '' === $title ) {
			return __( '(no title)', 'modula-best-grid-gallery' );
		}
		return $title;
	}

	/**
	 * @param \WP_Post $post     Gallery post.
	 * @param bool     $in_album Whether the gallery is referenced by an album.
	 * @return array<string, mixed>
	 */
	private static function build_gallery_row( $post, $in_album = false ) {
		$id           = (int) $post->ID;
		$item_counts  = self::count_gallery_items( $id );
		$thumbnails   = self::get_gallery_thumbnail_urls( $id, 3 );
		$layout_label = self::get_layout_label( $id );
		$author       = self::get_author_payload( (int) $post->post_author );
		$status       = $post->post_status;
		if ( ! in_array( $status, array( 'publish', 'draft', 'private', 'trash', 'future' ), true ) ) {
			$status = 'draft';
		}

		$restore_status = '';
		if ( 'trash' === $status ) {
			$meta_status    = get_post_meta( $id, '_wp_trash_meta_status', true );
			$restore_status = is_string( $meta_status ) && '' !== $meta_status
				? sanitize_key( $meta_status )
				: 'draft';
			if ( ! in_array( $restore_status, array( 'publish', 'draft', 'private' ), true ) ) {
				$restore_status = 'draft';
			}
		}

		$shortcode_rows = self::get_gallery_shortcode_rows( $id );
		$shortcode      = ! empty( $shortcode_rows[0]['code'] )
			? (string) $shortcode_rows[0]['code']
			: sprintf( '[modula id="%d"]', $id );
		$permalink      = \Modula\V2\Gallery_Post::permalink_pieces( $post );

		return array(
			'id'                       => $id,
			'type'                     => 'gallery',
			'title'                    => self::listing_display_title( $post ),
			'status'                   => $status,
			'slug'                     => $permalink['slug'],
			'permalinkPrefix'          => $permalink['permalinkPrefix'],
			'permalinkSuffix'          => $permalink['permalinkSuffix'],
			'isBeta'                   => \Modula\V2\Beta_Settings::is_beta_gallery( $id ),
			'hasClassicSettingsBackup' => \Modula\V2\Beta_Settings::has_classic_settings_backup( $id ),
			'classicEditorPreferred'   => \Modula\V2\Beta_Settings::has_classic_editor_preference( $id ),
			'hasPassword'              => '' !== (string) $post->post_password,
			'hasProofing'              => self::gallery_has_proofing( $id ),
			'inAlbum'                  => (bool) $in_album,
			'extraBadges'              => self::gallery_extra_badges( $id ),
			'thumbnailUrl'             => ! empty( $thumbnails[0] ) ? $thumbnails[0] : '',
			'thumbnailUrls'            => $thumbnails,
			'cover'                    => self::get_gallery_cover( $id ),
			'layoutLabel'              => $layout_label,
			'productType'              => self::product_type_key( $post ),
			'productTypeName'          => $layout_label,
			'items'                    => $item_counts,
			'shortcode'                => $shortcode,
			'shortcodes'               => array(
				'rows' => $shortcode_rows,
			),
			'updatedAt'                => gmdate( 'c', strtotime( $post->post_modified_gmt . ' UTC' ) ),
			'date'                     => str_replace( ' ', 'T', $post->post_date ),
			'timezone'                 => wp_timezone_string(),
			'createdAt'                => gmdate( 'c', strtotime( $post->post_date_gmt . ' UTC' ) ),
			'author'                   => $author,
			'editUrl'                  => get_edit_post_link( $id, 'raw' ) ? get_edit_post_link( $id, 'raw' ) : '',
			'viewUrl'                  => get_permalink( $id ) ? get_permalink( $id ) : '',
			'canEdit'                  => current_user_can( 'edit_post', $id ),
			'canDelete'                => current_user_can( 'delete_post', $id ),
			'restoreStatus'            => $restore_status,
		);
	}

	/**
	 * The badges an extension adds beside a gallery's title
	 * (GALLERY_BADGES_FILTER), kept to well-formed `{ id, label }` pairs with
	 * their optional string `description` and `icon`; other fields are dropped.
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return array{id: string, label: string, description?: string, icon?: string}[]
	 */
	private static function gallery_extra_badges( $gallery_id ) {
		$answer = apply_filters( self::GALLERY_BADGES_FILTER, array(), $gallery_id );
		if ( ! is_array( $answer ) ) {
			return array();
		}

		$badges = array();
		foreach ( $answer as $badge ) {
			if ( ! is_array( $badge ) || ! isset( $badge['id'], $badge['label'] ) || ! is_string( $badge['id'] ) || ! is_string( $badge['label'] ) ) {
				continue;
			}
			$id    = sanitize_key( $badge['id'] );
			$label = trim( $badge['label'] );
			if ( '' === $id || '' === $label ) {
				continue;
			}
			$badges[] = self::extra_badge_optional_fields(
				array(
					'id'    => $id,
					'label' => $label,
				),
				$badge
			);
		}
		return $badges;
	}

	/**
	 * Adds an extension badge's optional `description` (trimmed) and `icon`
	 * (a key) when the extension gave them as non-empty strings.
	 *
	 * @param array{id: string, label: string} $kept   The badge's id and label.
	 * @param array                            $answer The badge as the extension gave it.
	 * @return array{id: string, label: string, description?: string, icon?: string}
	 */
	private static function extra_badge_optional_fields( array $kept, array $answer ) {
		$description = isset( $answer['description'] ) && is_string( $answer['description'] ) ? trim( $answer['description'] ) : '';
		if ( '' !== $description ) {
			$kept['description'] = $description;
		}
		$icon = isset( $answer['icon'] ) && is_string( $answer['icon'] ) ? sanitize_key( $answer['icon'] ) : '';
		if ( '' !== $icon ) {
			$kept['icon'] = $icon;
		}
		return $kept;
	}

	/**
	 * @param \WP_Post $post Album post.
	 * @return array<string, mixed>
	 */
	private static function build_album_row( $post ) {
		$id           = (int) $post->ID;
		$item_counts  = self::count_album_items( $id );
		$members      = get_post_meta( $id, 'modula-album-galleries', true );
		$thumbnails   = self::get_album_thumbnail_urls( $id, is_array( $members ) ? $members : array(), 3 );
		$layout_label = self::get_album_layout_label( $id );
		$author       = self::get_author_payload( (int) $post->post_author );
		$status       = $post->post_status;
		if ( ! in_array( $status, array( 'publish', 'draft', 'private', 'trash', 'future' ), true ) ) {
			$status = 'draft';
		}

		$restore_status = '';
		if ( 'trash' === $status ) {
			$meta_status    = get_post_meta( $id, '_wp_trash_meta_status', true );
			$restore_status = is_string( $meta_status ) && '' !== $meta_status
				? sanitize_key( $meta_status )
				: 'draft';
			if ( ! in_array( $restore_status, array( 'publish', 'draft', 'private' ), true ) ) {
				$restore_status = 'draft';
			}
		}

		$shortcode      = sprintf( '[modula-album id="%d"]', $id );
		$shortcode_rows = array(
			array(
				'id'          => 'modula-album',
				'label'       => __( 'Embed album', 'modula-best-grid-gallery' ),
				'code'        => $shortcode,
				'description' => '',
			),
		);
		$permalink      = \Modula\V2\Gallery_Post::permalink_pieces( $post );

		return array(
			'id'                     => $id,
			'type'                   => 'album',
			'title'                  => self::listing_display_title( $post ),
			'status'                 => $status,
			'slug'                   => $permalink['slug'],
			'permalinkPrefix'        => $permalink['permalinkPrefix'],
			'permalinkSuffix'        => $permalink['permalinkSuffix'],
			'isBeta'                 => \Modula\V2\Beta_Settings::is_beta_album( $id ),
			'classicEditorPreferred' => \Modula\V2\Beta_Settings::has_classic_editor_preference( $id ),
			'hasPassword'            => '' !== (string) $post->post_password,
			'hasProofing'            => false,
			'inAlbum'                => false,
			'thumbnailUrl'           => ! empty( $thumbnails[0] ) ? $thumbnails[0] : '',
			'thumbnailUrls'          => $thumbnails,
			'cover'                  => array(
				'url'     => ! empty( $thumbnails[0] ) ? $thumbnails[0] : '',
				'isVideo' => false,
			),
			'layoutLabel'            => $layout_label,
			'productType'            => self::product_type_key( $post ),
			'productTypeName'        => $layout_label,
			'items'                  => $item_counts,
			'shortcode'              => $shortcode,
			'shortcodes'             => array(
				'rows' => $shortcode_rows,
			),
			'updatedAt'              => gmdate( 'c', strtotime( $post->post_modified_gmt . ' UTC' ) ),
			'date'                   => str_replace( ' ', 'T', $post->post_date ),
			'timezone'               => wp_timezone_string(),
			'createdAt'              => gmdate( 'c', strtotime( $post->post_date_gmt . ' UTC' ) ),
			'author'                 => $author,
			'editUrl'                => get_edit_post_link( $id, 'raw' ) ? get_edit_post_link( $id, 'raw' ) : '',
			'viewUrl'                => get_permalink( $id ) ? get_permalink( $id ) : '',
			'canEdit'                => current_user_can( 'edit_post', $id ),
			'canDelete'              => current_user_can( 'delete_post', $id ),
			'restoreStatus'          => $restore_status,
		);
	}

	/**
	 * Gallery shortcode rows for the listing shortcode cell (same source as gallery editor).
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return list<array{id:string,label:string,code:string,description:string}>
	 */
	private static function get_gallery_shortcode_rows( $gallery_id ) {
		$gallery_id = (int) $gallery_id;
		if ( $gallery_id < 1 ) {
			return array();
		}

		if ( class_exists( '\Modula\V2\Admin\Settings_Editor_Metabox', false ) ) {
			$rows = \Modula\V2\Admin\Settings_Editor_Metabox::get_gallery_shortcode_rows_for_editor( $gallery_id );
			if ( is_array( $rows ) && ! empty( $rows ) ) {
				return array_values( $rows );
			}
		}

		return array(
			array(
				'id'          => 'modula',
				'label'       => __( 'Embed gallery', 'modula-best-grid-gallery' ),
				'code'        => sprintf( '[modula id="%d"]', $gallery_id ),
				'description' => '',
			),
		);
	}

	/**
	 * Whether a classic album-galleries meta entry is a live gallery member.
	 *
	 * Soft-hides trash and missing posts (ADR 0026). Nested albums are not
	 * counted as gallery members on the listing.
	 *
	 * @param mixed $member Meta entry.
	 * @return bool
	 */
	private static function is_live_album_gallery_member( $member ) {
		if ( ! is_array( $member ) || empty( $member['id'] ) || ! is_numeric( $member['id'] ) ) {
			return false;
		}
		$item_type = ! empty( $member['itemType'] ) ? (string) $member['itemType'] : 'modula-gallery';
		if ( 'modula-album' === $item_type ) {
			return false;
		}
		$gallery_id = (int) $member['id'];
		$gallery    = get_post( $gallery_id );
		return $gallery
			&& 'modula-gallery' === $gallery->post_type
			&& 'trash' !== $gallery->post_status;
	}

	/**
	 * Whether an album-galleries meta entry is a live nested album.
	 *
	 * @param mixed $member Meta entry.
	 * @return bool
	 */
	private static function is_live_nested_album_member( $member ) {
		if ( ! is_array( $member ) || empty( $member['id'] ) || ! is_numeric( $member['id'] ) ) {
			return false;
		}
		if ( empty( $member['itemType'] ) || 'modula-album' !== (string) $member['itemType'] ) {
			return false;
		}
		$album = get_post( (int) $member['id'] );
		return $album
			&& 'modula-album' === $album->post_type
			&& 'trash' !== $album->post_status;
	}

	/**
	 * What an album holds directly: its live galleries and its live nested albums.
	 *
	 * @param int $album_id Album ID.
	 * @return array{images: int, videos: int, galleries: int, albums: int, total: int}
	 */
	private static function count_album_items( $album_id ) {
		$members   = get_post_meta( $album_id, 'modula-album-galleries', true );
		$galleries = 0;
		$albums    = 0;
		foreach ( is_array( $members ) ? $members : array() as $member ) {
			if ( self::is_live_album_gallery_member( $member ) ) {
				++$galleries;
				continue;
			}
			if ( self::is_live_nested_album_member( $member ) ) {
				++$albums;
			}
		}

		return array(
			'images'    => 0,
			'videos'    => 0,
			'galleries' => $galleries,
			'albums'    => $albums,
			'total'     => $galleries + $albums,
		);
	}

	/**
	 * @param int               $album_id Album ID.
	 * @param array<int, mixed> $members  Album members meta.
	 * @param int               $limit    Max URLs to return.
	 * @return string[]
	 */
	private static function get_album_thumbnail_urls( $album_id, $members, $limit = 3 ) {
		$limit = max( 1, (int) $limit );
		$urls  = array();

		$thumb_id = get_post_thumbnail_id( $album_id );
		if ( $thumb_id ) {
			$src = wp_get_attachment_image_src( (int) $thumb_id, 'thumbnail' );
			if ( $src && ! empty( $src[0] ) ) {
				$urls[] = $src[0];
			}
		}

		foreach ( $members as $member ) {
			if ( count( $urls ) >= $limit ) {
				break;
			}
			if ( ! self::is_live_album_gallery_member( $member ) ) {
				continue;
			}
			$url = self::get_album_member_thumbnail_url( $member );
			if ( $url && ! in_array( $url, $urls, true ) ) {
				$urls[] = $url;
			}
		}

		if ( count( $urls ) < $limit ) {
			foreach ( $members as $member ) {
				if ( count( $urls ) >= $limit ) {
					break;
				}
				if ( ! self::is_live_album_gallery_member( $member ) ) {
					continue;
				}
				if ( ! is_array( $member ) || empty( $member['id'] ) || ! is_numeric( $member['id'] ) ) {
					continue;
				}
				$item_type = ! empty( $member['itemType'] ) ? (string) $member['itemType'] : 'modula-gallery';
				if ( 'modula-album' === $item_type ) {
					continue;
				}
				$extra = self::get_gallery_thumbnail_urls( (int) $member['id'], $limit );
				foreach ( $extra as $url ) {
					if ( count( $urls ) >= $limit ) {
						break;
					}
					if ( ! in_array( $url, $urls, true ) ) {
						$urls[] = $url;
					}
				}
			}
		}

		return array_values( array_slice( $urls, 0, $limit ) );
	}

	/**
	 * @param int               $album_id Album ID.
	 * @param array<int, mixed> $members  Album members meta.
	 * @return string
	 */
	private static function get_album_thumbnail_url( $album_id, $members ) {
		$urls = self::get_album_thumbnail_urls( $album_id, $members, 1 );
		return ! empty( $urls[0] ) ? $urls[0] : '';
	}

	/**
	 * Resolve a thumbnail for one album member (gallery or nested album).
	 *
	 * @param mixed $member Album member meta row.
	 * @return string
	 */
	private static function get_album_member_thumbnail_url( $member ) {
		if ( ! is_array( $member ) ) {
			return '';
		}

		if ( ! empty( $member['coverThumb'] ) && is_string( $member['coverThumb'] ) ) {
			return $member['coverThumb'];
		}
		if ( ! empty( $member['thumb']['thumbnail'] ) && is_string( $member['thumb']['thumbnail'] ) ) {
			return $member['thumb']['thumbnail'];
		}
		if ( ! empty( $member['coverURL'] ) && is_string( $member['coverURL'] ) ) {
			return $member['coverURL'];
		}
		if ( ! empty( $member['thumb']['full'] ) && is_string( $member['thumb']['full'] ) ) {
			return $member['thumb']['full'];
		}

		if ( empty( $member['id'] ) || ! is_numeric( $member['id'] ) ) {
			return '';
		}

		$member_id = (int) $member['id'];
		$item_type = ! empty( $member['itemType'] ) ? (string) $member['itemType'] : 'modula-gallery';

		if ( 'modula-album' === $item_type ) {
			$nested_thumb_id = get_post_thumbnail_id( $member_id );
			if ( $nested_thumb_id ) {
				$src = wp_get_attachment_image_src( (int) $nested_thumb_id, 'thumbnail' );
				if ( $src && ! empty( $src[0] ) ) {
					return $src[0];
				}
			}

			if ( function_exists( 'modula_get_ablum_images_recursive' ) ) {
				$images = modula_get_ablum_images_recursive( $member_id );
				if ( is_array( $images ) ) {
					foreach ( $images as $row ) {
						if ( ! is_array( $row ) || empty( $row['id'] ) || ! is_numeric( $row['id'] ) ) {
							continue;
						}
						$src = wp_get_attachment_image_src( (int) $row['id'], 'thumbnail' );
						if ( $src && ! empty( $src[0] ) ) {
							return $src[0];
						}
					}
				}
			}

			$nested_members = get_post_meta( $member_id, 'modula-album-galleries', true );
			if ( is_array( $nested_members ) ) {
				foreach ( $nested_members as $nested_member ) {
					$url = self::get_album_member_thumbnail_url( $nested_member );
					if ( $url ) {
						return $url;
					}
				}
			}

			return '';
		}

		return self::get_first_thumbnail_url( $member_id );
	}

	/**
	 * Stored album type slug (`album_type`, or the older `type`), or ''.
	 *
	 * @param int $album_id Album ID.
	 * @return string
	 */
	private static function album_type_slug( $album_id ) {
		$settings = get_post_meta( $album_id, 'modula-album-settings', true );
		if ( ! is_array( $settings ) ) {
			return '';
		}
		if ( ! empty( $settings['album_type'] ) ) {
			return (string) $settings['album_type'];
		}
		if ( ! empty( $settings['type'] ) ) {
			return (string) $settings['type'];
		}
		return '';
	}

	/**
	 * Product name for an album type slug; unknown slugs pass through, empty is "Album".
	 *
	 * @param string $type Album type slug.
	 * @return string
	 */
	private static function album_type_label( $type ) {
		$labels = array(
			'grid'        => __( 'Grid', 'modula-best-grid-gallery' ),
			'custom-grid' => __( 'Custom grid', 'modula-best-grid-gallery' ),
		);
		if ( isset( $labels[ $type ] ) ) {
			return $labels[ $type ];
		}
		if ( '' !== $type ) {
			return $type;
		}
		return __( 'Album', 'modula-best-grid-gallery' );
	}

	/**
	 * @param int $album_id Album ID.
	 * @return string
	 */
	private static function get_album_layout_label( $album_id ) {
		return self::album_type_label( self::album_type_slug( $album_id ) );
	}

	/**
	 * Product type key for the Type column filter: `gallery:<gallery type>` or `album:<album type>`.
	 *
	 * The row type prefix keeps gallery and album types apart (both have `grid` and `custom-grid`).
	 * Empty when no type is stored, so the row has no Type filter value.
	 *
	 * @param \WP_Post $post Gallery or album post.
	 * @return string
	 */
	private static function product_type_key( $post ) {
		$is_album = 'modula-album' === $post->post_type;
		$slug     = $is_album ? self::album_type_slug( (int) $post->ID ) : self::gallery_type_slug( (int) $post->ID );
		$slug     = sanitize_key( $slug );
		if ( '' === $slug ) {
			return '';
		}
		return ( $is_album ? 'album:' : 'gallery:' ) . $slug;
	}

	/**
	 * @param int $gallery_id Gallery ID.
	 * @return array{images: int, videos: int, galleries: int, total: int}
	 */
	private static function count_gallery_items( $gallery_id ) {
		return Listing_Gallery_Items::counts( $gallery_id );
	}

	/**
	 * The gallery's catalog as its row, its preview and its photos pane read
	 * it: a bound gallery's media folder files as they are now.
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return array<int, array<string, mixed>>
	 */
	private static function get_gallery_images_catalog( $gallery_id ) {
		return Listing_Gallery_Items::shown( $gallery_id );
	}

	/**
	 * @param int $gallery_id Gallery ID.
	 * @param int $limit      Max URLs to return.
	 * @return string[]
	 */
	private static function get_gallery_thumbnail_urls( $gallery_id, $limit = 3 ) {
		$limit = max( 1, (int) $limit );
		$urls  = array();

		$featured_id = get_post_thumbnail_id( $gallery_id );
		if ( $featured_id ) {
			$src = wp_get_attachment_image_src( (int) $featured_id, 'thumbnail' );
			if ( $src && ! empty( $src[0] ) ) {
				$urls[] = $src[0];
			}
		}

		$images = self::get_gallery_images_catalog( $gallery_id );
		if ( empty( $images ) ) {
			return array_values( array_slice( $urls, 0, $limit ) );
		}

		foreach ( $images as $row ) {
			if ( count( $urls ) >= $limit ) {
				break;
			}
			if ( ! is_array( $row ) || ! isset( $row['id'] ) ) {
				continue;
			}
			$id = $row['id'];
			if ( is_numeric( $id ) ) {
				$src = wp_get_attachment_image_src( (int) $id, 'thumbnail' );
				if ( $src && ! empty( $src[0] ) && ! in_array( $src[0], $urls, true ) ) {
					$urls[] = $src[0];
					continue;
				}
			}
			if ( ! empty( $row['video_thumbnail'] ) && is_string( $row['video_thumbnail'] ) ) {
				$video_url = $row['video_thumbnail'];
				if ( ! in_array( $video_url, $urls, true ) ) {
					$urls[] = $video_url;
				}
			}
		}

		return array_values( array_slice( $urls, 0, $limit ) );
	}

	/**
	 * @param int $gallery_id Gallery ID.
	 * @return string
	 */
	private static function get_first_thumbnail_url( $gallery_id ) {
		$urls = self::get_gallery_thumbnail_urls( $gallery_id, 1 );
		return ! empty( $urls[0] ) ? $urls[0] : '';
	}

	/**
	 * Stored gallery type slug (v2 `general.type`, else classic `type`), or ''.
	 *
	 * Reads without the filter-list repair: the listing reads every gallery for its
	 * facets and must not write.
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return string
	 */
	private static function gallery_type_slug( $gallery_id ) {
		if ( class_exists( '\Modula\V2\Meta_Sync', false ) ) {
			$v2 = \Modula\V2\Meta_Sync::get_settings_v2( $gallery_id, false );
			if ( is_array( $v2 ) && isset( $v2['general']['type'] ) && is_string( $v2['general']['type'] ) && '' !== $v2['general']['type'] ) {
				return $v2['general']['type'];
			}
		}
		$flat = get_post_meta( $gallery_id, 'modula-settings', true );
		if ( is_array( $flat ) && isset( $flat['type'] ) ) {
			return (string) $flat['type'];
		}
		return '';
	}

	/**
	 * Product name for a gallery type slug, or '' for none.
	 *
	 * @param string $type Gallery type slug.
	 * @return string
	 */
	private static function gallery_type_label( $type ) {
		if ( '' === $type ) {
			return '';
		}
		return \Modula\V2\Settings\Gallery_Type_Labels::label_for( $type );
	}

	/**
	 * @param int $gallery_id Gallery ID.
	 * @return string
	 */
	private static function get_layout_label( $gallery_id ) {
		return self::gallery_type_label( self::gallery_type_slug( $gallery_id ) );
	}

	/**
	 * Whether a gallery has Client proofing on, by the rule the has-proofing clause applies.
	 *
	 * @param int $gallery_id Gallery ID.
	 * @return bool
	 */
	private static function gallery_has_proofing( $gallery_id ) {
		$flat = get_post_meta( $gallery_id, 'modula-settings', true );
		if ( isset( $flat['image_proofing'] ) && in_array( $flat['image_proofing'], self::PROOFING_ON_FLAT_VALUES, true ) ) {
			return true;
		}
		if ( ! class_exists( '\Modula\V2\Meta_Sync', false ) ) {
			return false;
		}
		// No repair: a row's projection reads the settings without writing them.
		$v2 = \Modula\V2\Meta_Sync::get_settings_v2( $gallery_id, false );
		return true === ( $v2['proofing']['imageProofing'] ?? null );
	}

	/**
	 * @param int $user_id Author ID.
	 * @return array{name: string, initials: string}
	 */
	private static function get_author_payload( $user_id ) {
		$user = get_userdata( $user_id );
		if ( ! $user ) {
			return array(
				'name'     => '',
				'initials' => '',
			);
		}
		$name     = $user->display_name;
		$parts    = preg_split( '/\s+/', trim( $name ) );
		$initials = '';
		if ( is_array( $parts ) ) {
			foreach ( array_slice( $parts, 0, 2 ) as $part ) {
				$initials .= strtoupper( substr( $part, 0, 1 ) );
			}
		}
		return array(
			'name'     => $name,
			'initials' => $initials,
		);
	}
}
