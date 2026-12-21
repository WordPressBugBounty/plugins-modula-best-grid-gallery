<?php
/**
 * What the Content page reads of gallery folders: the folder filter of its
 * list and the boot data of its sidebar (ADR 0061).
 *
 * @package Modula
 */

namespace Modula\Gallery_Folders;

use Modula\V2\Rest\Content_Page_Controller;
use WPChill\Folders\Memberships\Membership_Service;

defined( 'ABSPATH' ) || exit;

/**
 * The library answers which galleries a folder holds; the Content page lists
 * its own rows and keeps only those ids. No membership rule lives here.
 */
final class Gallery_Folder_Listing {

	/**
	 * Resolve a chosen folder view to the galleries the list keeps.
	 *
	 * A folder keeps the galleries filed directly in it (not in its
	 * subfolders); Unfiled keeps every gallery except the filed ones. Whatever
	 * their status: the list's status segments decide what shows, so a
	 * trashed gallery filed in a folder shows under Trash there. A folder id
	 * that is not a gallery folder (unknown, deleted, or another scope's) is
	 * not found and filters nothing. Reads are bounded by the filed galleries,
	 * never by every gallery.
	 *
	 * @param int|string $view Positive folder id, or `uncategorized`. Validated by the caller.
	 * @return array{view: int|string, found: bool, name: string, ancestors: array<int, array{id: int, name: string}>, gallery_ids: int[]|null, excluded_gallery_ids: int[]}
	 *         `gallery_ids`: the galleries kept, or null for no such limit (Unfiled, not found);
	 *         `excluded_gallery_ids`: the galleries left out (Unfiled's filed ones);
	 *         `ancestors` is root first, without the folder.
	 */
	public static function filter( $view ) {
		$folders     = Gallery_Scope::folders();
		$memberships = Gallery_Scope::memberships();
		$filter      = array(
			'view'                 => $view,
			'found'                => false,
			'name'                 => '',
			'ancestors'            => array(),
			'gallery_ids'          => null,
			'excluded_gallery_ids' => array(),
		);
		if ( null === $folders || null === $memberships ) {
			return $filter;
		}

		$flat = $folders->list_flat();
		if ( Content_Page_Controller::FOLDER_VIEW_UNFILED === $view ) {
			$filter['found']                = true;
			$filter['name']                 = Gallery_Scope::unfiled_label();
			$filter['excluded_gallery_ids'] = self::filed_gallery_ids( $memberships, array_column( $flat, 'id' ) );
			return $filter;
		}

		$path = self::folder_path( $flat, (int) $view );
		if ( null === $path ) {
			return $filter;
		}
		$folder                = array_pop( $path );
		$filter['found']       = true;
		$filter['name']        = $folder['name'];
		$filter['ancestors']   = $path;
		$filter['gallery_ids'] = self::filed_gallery_ids( $memberships, array( $folder['id'] ) );
		return $filter;
	}

	/**
	 * Where a gallery is filed: its folder and that folder's path, for the
	 * Content page's photos pane (its breadcrumb). One membership read and
	 * one folder-tree read.
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return array{id: int, name: string, ancestors: array<int, array{id: int, name: string}>}|null
	 *         Null when the gallery is in no gallery folder (or without the library).
	 */
	public static function gallery_folder( $gallery_id ) {
		$folders     = Gallery_Scope::folders();
		$memberships = Gallery_Scope::memberships();
		if ( null === $folders || null === $memberships ) {
			return null;
		}

		$folder_id = (int) $memberships->folder_for_object( (int) $gallery_id, Gallery_Scope::POST_TYPE );
		$path      = $folder_id > 0 ? self::folder_path( $folders->list_flat(), $folder_id ) : null;
		if ( null === $path ) {
			return null;
		}
		$folder = array_pop( $path );
		return array(
			'id'        => $folder['id'],
			'name'      => $folder['name'],
			'ancestors' => $path,
		);
	}

	/**
	 * Boot data the Content page needs to mount the library's organizer
	 * sidebar for gallery folders.
	 *
	 * @return array{scope: array, canManage: bool, userId: int, createQueryArg: string, hostSections: array[]}|null
	 *         Null when the gallery scope is not registered (no library). `hostSections`
	 *         are the sections registered for the gallery scope (Albums), as the library projects them.
	 */
	public static function client_config() {
		$scope = Gallery_Scope::scope();
		if ( null === $scope ) {
			return null;
		}

		return array(
			'scope'          => $scope->definition(),
			'canManage'      => $scope->user_can_manage( wp_get_current_user() ),
			'userId'         => get_current_user_id(),
			'createQueryArg' => Gallery_Scope::CREATE_QUERY_ARG,
			'hostSections'   => function_exists( 'wpchill_folders_host_section_definitions' ) ? wpchill_folders_host_section_definitions( Gallery_Scope::ID ) : array(),
		);
	}

	/**
	 * The galleries filed in these folders, whatever their status.
	 *
	 * @param Membership_Service $memberships The scope's memberships.
	 * @param int[]              $folder_ids  Gallery folder ids.
	 * @return int[] Gallery ids in id order, each once.
	 */
	private static function filed_gallery_ids( Membership_Service $memberships, array $folder_ids ) {
		$by_folder = $memberships->object_ids_in_folders( array_map( 'intval', $folder_ids ), Gallery_Scope::POST_TYPE );
		$ids       = array() === $by_folder ? array() : array_unique( array_merge( ...array_values( $by_folder ) ) );
		sort( $ids );
		return array_values( $ids );
	}

	/**
	 * A folder and its ancestors, root first.
	 *
	 * @param array[] $flat      The scope's folders, as the library presents them.
	 * @param int     $folder_id Folder id.
	 * @return array<int, array{id: int, name: string}>|null Null when the folder is not in the list.
	 */
	private static function folder_path( array $flat, $folder_id ) {
		$by_id = array_column( $flat, null, 'id' );
		$path  = array();
		// A parent outside the list or a cycle ends the walk; the tree never holds one.
		while ( isset( $by_id[ $folder_id ] ) && ! isset( $path[ $folder_id ] ) ) {
			$folder             = $by_id[ $folder_id ];
			$path[ $folder_id ] = array(
				'id'   => (int) $folder['id'],
				'name' => (string) $folder['name'],
			);
			$folder_id          = (int) $folder['parent_id'];
		}
		return $path ? array_reverse( array_values( $path ) ) : null;
	}
}
