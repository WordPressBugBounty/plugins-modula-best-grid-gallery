<?php
/**
 * Modula's gallery folder scope (ADR 0061): folders in which galleries are
 * filed on the Content page. Unrelated to bound galleries (ADR 0019): filing
 * a gallery writes nothing to it.
 *
 * @package Modula
 */

namespace Modula\Gallery_Folders;

use Modula\V2\Admin\Beta_Gallery_Admin;
use Modula\V2\Rest\Content_Page_Controller;
use WPChill\Folders\Folders\Folder_Service;
use WPChill\Folders\Memberships\Membership_Service;
use WPChill\Folders\Scopes\Folder_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the scope and keeps memberships true through a gallery's life:
 * trash keeps the folder, permanent deletion removes it, a duplicate is filed
 * with its original.
 */
final class Gallery_Scope {

	/** Scope id: the `scope` of the library's REST requests for gallery folders. */
	const ID = 'modula-galleries';

	/**
	 * The gallery post type, the only object type the scope holds. Lite has
	 * no other constant for it (the CPT class keeps a filtered property).
	 */
	const POST_TYPE = 'modula-gallery';

	/**
	 * Query arg of the Content page's New gallery URL (post-new.php): the
	 * gallery folder to file the new gallery in.
	 */
	const CREATE_QUERY_ARG = 'modula_gallery_folder';

	/**
	 * Register the scope and its object provider with wpchill-folders, then
	 * follow galleries' lifecycle.
	 *
	 * Runs on `init` (labels are translated), in Lite with or without Pro.
	 *
	 * @return void
	 */
	public static function register() {
		if ( ! function_exists( 'wpchill_folders_register_scope' ) || ! function_exists( 'wpchill_folders_register_object_provider' ) ) {
			return;
		}

		$registered = wpchill_folders_register_scope(
			array(
				'id'              => self::ID,
				// "Folders", not "Gallery folders": read beside the Galleries
				// section, that heading was taken for folders bound to galleries.
				'heading'         => __( 'Folders', 'modula-best-grid-gallery' ),
				'all_label'       => __( 'All galleries', 'modula-best-grid-gallery' ),
				'count_label'     => array(
					'singular' => __( 'gallery', 'modula-best-grid-gallery' ),
					'plural'   => __( 'galleries', 'modula-best-grid-gallery' ),
				),
				'empty_text'      => __( 'No galleries here yet. Drag galleries onto this folder.', 'modula-best-grid-gallery' ),
				'unfiled_label'   => self::unfiled_label(),
				// Shown while there are no gallery folders: users looked here
				// for their media folders, which are a separate tree (ADR 0061).
				'no_folders_text' => __( 'Folders here organize your galleries. Media Library folders are separate.', 'modula-best-grid-gallery' ),
				'object_types'    => array( self::POST_TYPE ),
				'can_manage'      => array( self::class, 'user_can_manage' ),
				'can_view'        => array( self::class, 'user_can_view' ),
				'can_move'        => array( self::class, 'user_can_move' ),
			)
		);
		if ( ! $registered || ! wpchill_folders_register_object_provider( self::POST_TYPE, new Gallery_Object_Provider() ) ) {
			return;
		}

		add_action( 'before_delete_post', array( self::class, 'forget_deleted_gallery' ) );
		// One rule for every copy: the duplicator's (row action, Content page)
		// and the abilities API's own copy.
		add_action( 'modula_duplicate_gallery', array( self::class, 'file_duplicate' ), 10, 2 );
		add_action( 'modula_gallery_copied', array( self::class, 'file_duplicate' ), 10, 2 );
		add_action( 'wp_insert_post', array( self::class, 'file_created_gallery' ), 10, 3 );
	}

	/**
	 * The name of the galleries in no folder (the library's Unfiled), on the
	 * sidebar row through the scope and above the table through `/listing`.
	 *
	 * @return string
	 */
	public static function unfiled_label() {
		return __( 'Not in a folder', 'modula-best-grid-gallery' );
	}

	/**
	 * Managing gallery folders needs the capability to edit galleries.
	 *
	 * @param \WP_User|object $user User the library asks about.
	 * @return bool
	 */
	public static function user_can_manage( $user ) {
		$type = get_post_type_object( self::POST_TYPE );
		return null !== $type && user_can( $user, $type->cap->edit_posts );
	}

	/**
	 * Seeing the tree needs what opening the Content page needs. That rule is
	 * the listing's and answers for the current user, which is whom the
	 * library asks; any other user is refused.
	 *
	 * @param \WP_User|object $user User the library asks about.
	 * @return bool
	 */
	public static function user_can_view( $user ) {
		return get_current_user_id() === (int) $user->ID && array() !== Content_Page_Controller::listable_post_types();
	}

	/**
	 * Moving a gallery needs the capability to edit that gallery. Any other
	 * post passed under the gallery type is refused.
	 *
	 * A post that no longer exists has no rights to protect: the library asks
	 * about it only for a membership row left behind (a move or Undo skips a
	 * gallery its provider does not report first), and deleting the folder
	 * that holds such a row must not be refused for everyone.
	 *
	 * @param int             $object_id   Post id.
	 * @param string          $object_type Object type of the request.
	 * @param \WP_User|object $user        User the library asks about.
	 * @return bool
	 */
	public static function user_can_move( $object_id, $object_type, $user ) {
		if ( self::POST_TYPE !== $object_type ) {
			return false;
		}
		$post_type = get_post_type( $object_id );
		if ( false === $post_type ) {
			return true;
		}
		return self::POST_TYPE === $post_type && user_can( $user, 'edit_post', $object_id );
	}

	/**
	 * `before_delete_post`: a permanently deleted gallery leaves its folder.
	 * Trash runs no hook here; the provider stops counting a trashed gallery
	 * and its membership is kept for a restore.
	 *
	 * @param int $post_id Post being deleted.
	 * @return void
	 */
	public static function forget_deleted_gallery( $post_id ) {
		// Every post deletion runs this hook; only a gallery's needs the library's services.
		if ( self::POST_TYPE !== get_post_type( $post_id ) ) {
			return;
		}
		$memberships = self::memberships();
		if ( null === $memberships ) {
			return;
		}

		$result = $memberships->unassign(
			array(
				'object_id'   => (int) $post_id,
				'object_type' => self::POST_TYPE,
			)
		);
		if ( is_wp_error( $result ) ) {
			// The deletion cannot be stopped from here. A row left behind is
			// harmless to users (counts and moves skip a gallery that no longer
			// exists), so it is only logged for whoever reads the debug log.
			// phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- no request to report to during a deletion.
			error_log( sprintf( 'Modula: gallery %d left its gallery folder row behind: %s', (int) $post_id, $result->get_error_message() ) );
		}
	}

	/**
	 * `modula_duplicate_gallery` and `modula_gallery_copied`: file a gallery's
	 * copy in the original's folder. The duplicator (row action, Content page,
	 * albums too) fires the first; the abilities API copies a gallery itself
	 * (`Abilities\Lifecycle::copy()`) and fires the second.
	 *
	 * @param int            $copy_id  New post id.
	 * @param \WP_Post|mixed $original Post that was copied.
	 * @return void
	 */
	public static function file_duplicate( $copy_id, $original ) {
		$memberships = self::memberships();
		if ( null === $memberships || ! is_object( $original ) || self::POST_TYPE !== $original->post_type ) {
			return;
		}

		$folder_id = $memberships->folder_for_object( (int) $original->ID, self::POST_TYPE );
		if ( null === $folder_id ) {
			return;
		}

		$memberships->assign(
			array(
				'folder_id'   => $folder_id,
				'object_id'   => (int) $copy_id,
				'object_type' => self::POST_TYPE,
			)
		);
	}

	/**
	 * `wp_insert_post`: a gallery created from the Content page's New gallery
	 * while a folder is chosen is filed in that folder. post-new.php inserts
	 * the auto-draft with the create-choice query args, as for the editor
	 * choice. The folder must be a gallery folder and the user must be allowed
	 * to manage gallery folders and move this gallery, as for a move.
	 *
	 * @param int            $post_id Post id.
	 * @param \WP_Post|mixed $post    Inserted post.
	 * @param bool           $update  Whether an existing post was updated.
	 * @return void
	 */
	public static function file_created_gallery( $post_id, $post, $update ) {
		if ( $update || ! is_object( $post ) || self::POST_TYPE !== $post->post_type ) {
			return;
		}
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- presence check; the create nonce is verified next.
		if ( ! isset( $_GET[ self::CREATE_QUERY_ARG ] ) || ! Beta_Gallery_Admin::is_create_choice_request( self::POST_TYPE ) ) {
			return;
		}

		$folder_id = sanitize_text_field( wp_unslash( $_GET[ self::CREATE_QUERY_ARG ] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- verified by is_create_choice_request() above.
		$scope     = self::scope();
		$user      = wp_get_current_user();
		if ( ! ctype_digit( $folder_id ) || null === $scope || ! $scope->user_can_manage( $user ) || ! $scope->user_can_move( (int) $post_id, self::POST_TYPE, $user ) ) {
			return;
		}

		// Best effort: the gallery is being created whatever happens here, and
		// filing it is a convenience. The service refuses a folder outside the
		// scope or deleted since the page loaded; the gallery is then unfiled,
		// as if created from All galleries, and can be moved later.
		self::memberships()->assign(
			array(
				'folder_id'   => (int) $folder_id,
				'object_id'   => (int) $post_id,
				'object_type' => self::POST_TYPE,
			)
		);
	}

	/**
	 * The registered gallery scope.
	 *
	 * The library's public functions are checked because another plugin may
	 * have loaded an older copy of the library first.
	 *
	 * @return Folder_Scope|null Null when the scope is not registered.
	 */
	public static function scope() {
		return function_exists( 'wpchill_folders_scope' ) ? wpchill_folders_scope( self::ID ) : null;
	}

	/**
	 * The library's membership service for this scope, the one its REST uses.
	 *
	 * @return Membership_Service|null Null when the scope is not registered.
	 */
	public static function memberships() {
		return function_exists( 'wpchill_folders_scoped_memberships' ) ? wpchill_folders_scoped_memberships( self::ID ) : null;
	}

	/**
	 * The library's folder service for this scope's tree, the one its REST uses.
	 *
	 * @return Folder_Service|null Null when the scope is not registered.
	 */
	public static function folders() {
		return function_exists( 'wpchill_folders_scoped_folders' ) ? wpchill_folders_scoped_folders( self::ID ) : null;
	}
}
