<?php
/**
 * Membership application service (REST façade).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Memberships;

use WPChill\Folders\Favorites\Favorite_Repository;
use WPChill\Folders\Folders\Folder_Repository;
use WPChill\Folders\Objects\Foldable_Object_Provider;
use WPChill\Folders\Plugin;
use WPChill\Folders\Scopes\Folder_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * Class Membership_Service
 */
final class Membership_Service {

	/**
	 * @var Membership_Repository
	 */
	private $memberships;

	/**
	 * @var Folder_Repository
	 */
	private $folders;

	/**
	 * @var Foldable_Object_Provider
	 */
	private $objects;

	/**
	 * @var Favorite_Repository|null
	 */
	private $favorites = null;

	/**
	 * @var Folder_Scope
	 */
	private $scope;

	/**
	 * A policy set in place of the registered one (tests). The site's policy is the `entry_policy`
	 * slot, read on each filing: one for the site, not per instance, so no entry point can skip it.
	 *
	 * @var Folder_Entry_Policy|null
	 */
	private static $entry_policy = null;

	/**
	 * @param Membership_Repository    $memberships Membership store.
	 * @param Folder_Repository        $folders     Folder store.
	 * @param Foldable_Object_Provider $objects     Foldable object listing.
	 */
	public function __construct(
		Membership_Repository $memberships,
		Folder_Repository $folders,
		Foldable_Object_Provider $objects
	) {
		$this->memberships = $memberships;
		$this->folders     = $folders;
		$this->objects     = $objects;
		$this->scope       = Folder_Scope::media();
	}

	/**
	 * The same service for a host scope: its folders, its object types, its
	 * objects as the provider reports them, and no favorites.
	 *
	 * @param Folder_Scope             $scope   Folder scope.
	 * @param Foldable_Object_Provider $objects Provider that answers for the scope's object types.
	 * @return self
	 */
	public function for_scope( Folder_Scope $scope, Foldable_Object_Provider $objects ) {
		if ( $scope->is_media() ) {
			return $this;
		}
		$scoped            = clone $this;
		$scoped->scope     = $scope;
		$scoped->folders   = $this->folders->for_scope( $scope->id() );
		$scoped->objects   = $objects;
		$scoped->favorites = null;
		return $scoped;
	}

	/**
	 * Moves of many objects within this scope, with Undo.
	 *
	 * @param Move_Undo_Store $undo_store Undo records.
	 * @return Folder_Move_Service
	 */
	public function mover( Move_Undo_Store $undo_store ) {
		return new Folder_Move_Service( $this->memberships, $this->folders, $this->objects, $this->scope, $undo_store, $this->entry_policy() );
	}

	/**
	 * Use a policy in place of the registered one (tests), or go back to the registered one (null).
	 *
	 * @param Folder_Entry_Policy|null $policy Policy.
	 * @return void
	 */
	public static function set_entry_policy( ?Folder_Entry_Policy $policy ) {
		self::$entry_policy = $policy;
	}

	/**
	 * @return Folder_Entry_Policy|null The policy for this scope: media only; null when none is registered.
	 */
	private function entry_policy() {
		if ( ! $this->scope->is_media() ) {
			return null;
		}
		return self::$entry_policy ?? Plugin::service( 'entry_policy' );
	}

	/**
	 * Hand what was just filed to the entry policy.
	 *
	 * @param array    $row         Present row of the change (by value; returned with `storage`).
	 * @param int      $object_id   Object id.
	 * @param int|null $folder_id   Folder now, or null.
	 * @param string   $object_type Object type.
	 * @return array The row, with `storage` when the policy did something.
	 */
	private function with_entry( array $row, $object_id, $folder_id, $object_type ) {
		$policy = $this->entry_policy();
		if ( null === $policy ) {
			return $row;
		}
		$storage = $policy->filed( array( (int) $object_id ), $folder_id, $object_type );
		if ( array() !== $storage ) {
			$row['storage'] = $storage;
		}
		return $row;
	}

	/**
	 * Optional favorites store for Favorites view and is_favorite flags.
	 *
	 * @param Favorite_Repository $favorites Favorites store.
	 * @return void
	 */
	public function set_favorites( Favorite_Repository $favorites ) {
		$this->favorites = $favorites;
	}

	/** Current single media folder location, without scanning the organizer. */
	public function folder_for_object( $object_id, $object_type = 'attachment' ) {
		return $this->memberships->folder_for_object( $object_id, $object_type );
	}

	/**
	 * The media folders of many objects in one read (a host checking the
	 * objects on screen against the folders it follows).
	 *
	 * @param int[]  $object_ids  Object ids (callers bound the list).
	 * @param string $object_type Object type.
	 * @return array<int, int[]> object_id => folder ids; unfiled objects left out.
	 */
	public function folder_ids_for_objects( array $object_ids, $object_type = 'attachment' ) {
		return array() === $object_ids ? array() : $this->memberships->folder_ids_for_objects( $object_ids, $object_type );
	}

	/**
	 * The members of many media folders in one read, without the per-object
	 * favorite flags list_objects() adds.
	 *
	 * @param int[]  $folder_ids  Folder ids (callers bound the list).
	 * @param string $object_type Object type.
	 * @return array<int, int[]> folder_id => object ids in id order; empty folders left out.
	 */
	public function object_ids_in_folders( array $folder_ids, $object_type = 'attachment' ) {
		return array() === $folder_ids ? array() : $this->memberships->object_ids_in_folders( $folder_ids, $object_type );
	}

	/**
	 * Assign or move an object into a media folder (single-folder UX).
	 *
	 * @param array $input folder_id, object_id, object_type (optional).
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function assign( array $input ) {
		$refusal = $this->assign_refusal( $input );
		if ( null !== $refusal ) {
			return $refusal;
		}

		$folder_id   = (int) $input['folder_id'];
		$object_id   = (int) $input['object_id'];
		$object_type = isset( $input['object_type'] ) ? (string) $input['object_type'] : 'attachment';

		$previous_folder_id = $this->memberships->folder_for_object( $object_id, $object_type );
		$row                = $this->memberships->assign( $folder_id, $object_id, $object_type );
		if ( isset( $row['id'] ) && 0 === (int) $row['id'] ) {
			// Deleted between the check and the write; the object kept its folder.
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		$row = $this->present_change( $object_id, $object_type, $folder_id, $previous_folder_id );
		return $this->with_entry( $row, $object_id, $folder_id, $object_type );
	}

	/**
	 * Why assign() would refuse this input, without writing.
	 *
	 * @param array $input folder_id, object_id, object_type (optional).
	 * @return \WP_Error|array{code:string,message:string}|null Null when assign() would file it.
	 */
	public function assign_refusal( array $input ) {
		$folder_id   = isset( $input['folder_id'] ) ? (int) $input['folder_id'] : 0;
		$object_id   = isset( $input['object_id'] ) ? (int) $input['object_id'] : 0;
		$object_type = isset( $input['object_type'] ) ? (string) $input['object_type'] : 'attachment';

		if ( $folder_id <= 0 || $object_id <= 0 ) {
			return $this->error( 'wpchill_folders_invalid_membership', 'folder_id and object_id are required.' );
		}

		if ( ! $this->scope->holds( $object_type ) ) {
			return $this->object_type_error();
		}

		if ( null === $this->folders->find( $folder_id ) ) {
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		return null;
	}

	/**
	 * Clear membership for an object (Uncategorized / single-folder UX).
	 *
	 * @param array $input object_id (required), object_type (optional, default attachment).
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function unassign( array $input ) {
		$object_id   = isset( $input['object_id'] ) ? (int) $input['object_id'] : 0;
		$object_type = isset( $input['object_type'] ) ? (string) $input['object_type'] : 'attachment';

		if ( $object_id <= 0 ) {
			return $this->error( 'wpchill_folders_invalid_membership', 'object_id is required.' );
		}

		if ( ! $this->scope->holds( $object_type ) ) {
			return $this->object_type_error();
		}

		$previous_folder_id = $this->memberships->folder_for_object( $object_id, $object_type );
		$this->memberships->clear_for_object( $object_id, $object_type );

		$row = $this->present_change( $object_id, $object_type, null, $previous_folder_id );
		return $this->with_entry( $row, $object_id, null, $object_type );
	}

	/**
	 * File an object in exactly the folders it was in before a filing its caller undoes (a transfer
	 * onto storage that failed), a tree copy's included, in their earlier order so the earliest stays
	 * first. Without the entry policy: going back starts no transfer. An empty list leaves it Unfiled.
	 *
	 * @param int    $object_id   Object id.
	 * @param int[]  $folder_ids  Its folders as folder_ids_for_objects() read them before; earliest first.
	 * @param string $object_type Object type.
	 * @return bool Whether the object is in exactly those folders now (false: a folder is gone, or a write failed).
	 */
	public function restore_places( $object_id, array $folder_ids, $object_type = 'attachment' ) {
		$object_id  = (int) $object_id;
		$folder_ids = array_values( array_map( 'intval', $folder_ids ) );
		if ( $object_id <= 0 || ! $this->scope->holds( $object_type ) ) {
			return false;
		}

		$this->memberships->clear_for_object( $object_id, $object_type );
		foreach ( $folder_ids as $folder_id ) {
			$this->memberships->add( $folder_id, $object_id, $object_type );
		}

		// One read checks the clear and every add.
		$now = $this->memberships->folder_ids_for_objects( array( $object_id ), $object_type );
		$now = isset( $now[ $object_id ] ) ? array_map( 'intval', $now[ $object_id ] ) : array();
		return $now === $folder_ids;
	}

	/**
	 * List objects for All, Uncategorized, Favorites, or a folder id.
	 *
	 * @param string|int $folder      all|uncategorized|favorites|folder id.
	 * @param string     $object_type Object type.
	 * @return array[]
	 */
	public function list_objects( $folder, $object_type = 'attachment' ) {
		$folder = is_string( $folder ) ? strtolower( trim( $folder ) ) : $folder;

		if ( 'all' === $folder ) {
			return $this->list_all( $object_type );
		}

		if ( 'uncategorized' === $folder ) {
			return $this->list_uncategorized( $object_type );
		}

		if ( 'favorites' === $folder ) {
			return $this->list_favorites( $object_type );
		}

		$folder_id = (int) $folder;
		if ( $folder_id <= 0 ) {
			return array();
		}

		if ( null === $this->folders->find( $folder_id ) ) {
			return array();
		}

		$ids = $this->memberships->object_ids_in_folder( $folder_id, $object_type );
		if ( $this->counts_through_provider() ) {
			$ids = $this->objects->existing_object_ids( $ids, $object_type );
		}
		$out = array();
		foreach ( $ids as $object_id ) {
			$out[] = $this->present( $object_id, $object_type, $folder_id );
		}
		return $out;
	}

	/**
	 * Build REST list payload with folder filter echo and optional pagination.
	 *
	 * @param string|int $folder      all|uncategorized|favorites|folder id.
	 * @param string     $object_type Object type.
	 * @param int        $page        1-based page (0 = return all, no paging meta).
	 * @param int        $per_page    Page size when page >= 1.
	 * @param callable   $order       Optional reorder of the whole list before paging (rows => rows).
	 * @return array{folder:string|int,object_type:string,objects:array[],total?:int,page?:int,per_page?:int}|\WP_Error|array{code:string,message:string}
	 *         An object type the scope does not hold is refused, as on assign and move: the
	 *         provider registry answers for every type, so it would list another scope's objects.
	 */
	public function list_payload( $folder, $object_type = 'attachment', $page = 0, $per_page = 40, ?callable $order = null ) {
		if ( ! $this->scope->holds( $object_type ) ) {
			return $this->object_type_error();
		}

		$normalized = $this->normalize_folder_param( $folder );
		$objects    = $this->list_objects( $normalized, $object_type );
		if ( null !== $order ) {
			$objects = $order( $objects );
		}
		$total      = count( $objects );
		$page       = (int) $page;
		$per_page   = (int) $per_page;

		$payload = array(
			'folder'      => $normalized,
			'object_type' => (string) $object_type,
			'objects'     => $objects,
		);

		if ( $page >= 1 ) {
			if ( $per_page < 1 ) {
				$per_page = 40;
			}
			if ( $per_page > 200 ) {
				$per_page = 200;
			}
			$offset             = ( $page - 1 ) * $per_page;
			$payload['objects'] = array_slice( $objects, $offset, $per_page );
			$payload['total']   = $total;
			$payload['page']    = $page;
			$payload['per_page'] = $per_page;
		}

		return $payload;
	}

	/**
	 * Wrap a nested media folder tree with media folder counts.
	 *
	 * Direct membership only. Does not list foldable objects.
	 *
	 * @param array[] $tree        Nested media folder nodes.
	 * @param string  $object_type Object type.
	 * @return array{tree:array[],all_count:int,uncategorized_count:int}
	 */
	public function tree_payload( array $tree, $object_type = 'attachment' ) {
		if ( $this->counts_through_provider() ) {
			return $this->provider_tree_payload( $tree );
		}

		$object_type = (string) $object_type;
		$by_folder   = $this->memberships->counts_by_folder( $object_type );
		$assigned    = array_map( 'intval', array_keys( $this->memberships->folder_map_for_type( $object_type ) ) );

		$payload = array(
			'tree'                => $this->with_object_counts( $tree, $by_folder ),
			'all_count'           => $this->objects->count_objects( $object_type ),
			'uncategorized_count' => $this->objects->count_objects_not_in( $assigned, $object_type ),
		);

		if ( null !== $this->favorites ) {
			$payload['favorites_count'] = $this->favorites->count( $object_type );
		}

		return $payload;
	}

	/**
	 * A host scope's tree payload. Every count is of objects the provider
	 * still reports, over each object type of the scope. Per type: one
	 * membership read, one provider check of the filed ids and one provider
	 * count; never one per folder, never a listing of every object.
	 *
	 * Each node also carries `filed_count`: every object filed directly in it,
	 * trashed ones too, which deleting the folder returns to Unfiled.
	 *
	 * @param array[] $tree Nested folder nodes of the scope.
	 * @return array{tree:array[],all_count:int,uncategorized_count:int}
	 */
	private function provider_tree_payload( array $tree ) {
		$by_folder       = array();
		$filed_by_folder = array();
		$all             = 0;
		$filed           = 0;
		foreach ( $this->scope->object_types() as $object_type ) {
			$folder_of = $this->memberships->folder_map_for_type( $object_type );
			foreach ( $folder_of as $folder_id ) {
				$filed_by_folder[ (int) $folder_id ] = ( isset( $filed_by_folder[ (int) $folder_id ] ) ? $filed_by_folder[ (int) $folder_id ] : 0 ) + 1;
			}
			foreach ( $this->objects->existing_object_ids( array_keys( $folder_of ), $object_type ) as $object_id ) {
				$folder_id               = (int) $folder_of[ $object_id ];
				$by_folder[ $folder_id ] = ( isset( $by_folder[ $folder_id ] ) ? $by_folder[ $folder_id ] : 0 ) + 1;
				++$filed;
			}
			$all += $this->objects->count_objects( $object_type );
		}

		return array(
			'tree'                => $this->with_object_counts( $tree, $by_folder, $filed_by_folder ),
			'all_count'           => $all,
			'uncategorized_count' => max( 0, $all - $filed ),
		);
	}

	/**
	 * Whether counts and ids go through the provider. A host's objects can be
	 * deleted or trashed without the library hearing of it, so a host scope
	 * keeps only the ids its provider reports. Media keeps its payload exactly
	 * as before: attachment deletion clears memberships.
	 *
	 * @return bool
	 */
	private function counts_through_provider() {
		return ! $this->scope->is_media();
	}

	/**
	 * @return \WP_Error|array{code:string,message:string,data?:array}
	 */
	private function object_type_error() {
		return $this->error( 'wpchill_folders_object_type_not_in_scope', 'This folder scope does not hold that object type.' );
	}

	/**
	 * @param array[]             $nodes           Nested media folder nodes.
	 * @param array<int,int>      $by_folder       folder_id => direct membership count.
	 * @param array<int,int>|null $filed_by_folder folder_id => every filed object (host scopes), or null for no `filed_count`.
	 * @return array[]
	 */
	private function with_object_counts( array $nodes, array $by_folder, ?array $filed_by_folder = null ) {
		$out = array();
		foreach ( $nodes as $node ) {
			if ( ! is_array( $node ) ) {
				continue;
			}
			$id                   = isset( $node['id'] ) ? (int) $node['id'] : 0;
			$node['object_count'] = ( $id > 0 && isset( $by_folder[ $id ] ) ) ? (int) $by_folder[ $id ] : 0;
			if ( null !== $filed_by_folder ) {
				$node['filed_count'] = isset( $filed_by_folder[ $id ] ) ? (int) $filed_by_folder[ $id ] : 0;
			}
			if ( isset( $node['children'] ) && is_array( $node['children'] ) ) {
				$node['children'] = $this->with_object_counts( $node['children'], $by_folder, $filed_by_folder );
			}
			$out[] = $node;
		}
		return $out;
	}

	/**
	 * @param string $object_type Object type.
	 * @return array[]
	 */
	private function list_all( $object_type ) {
		$map = $this->memberships->folder_map_for_type( $object_type );
		$out = array();
		foreach ( $this->objects->list_objects( $object_type ) as $row ) {
			$object_id = (int) $row['object_id'];
			$folder_id = isset( $map[ $object_id ] ) ? (int) $map[ $object_id ] : null;
			$out[]       = $this->present( $object_id, $object_type, $folder_id );
		}
		return $out;
	}

	/**
	 * @param string $object_type Object type.
	 * @return array[]
	 */
	private function list_uncategorized( $object_type ) {
		$map = $this->memberships->folder_map_for_type( $object_type );
		$out = array();
		foreach ( $this->objects->list_objects( $object_type ) as $row ) {
			$object_id = (int) $row['object_id'];
			if ( isset( $map[ $object_id ] ) ) {
				continue;
			}
			$out[] = $this->present( $object_id, $object_type, null );
		}
		return $out;
	}

	/**
	 * @param string $object_type Object type.
	 * @return array[]
	 */
	private function list_favorites( $object_type ) {
		if ( null === $this->favorites ) {
			return array();
		}

		$map = $this->memberships->folder_map_for_type( $object_type );
		$out = array();
		foreach ( $this->favorites->object_ids( $object_type ) as $object_id ) {
			$folder_id = isset( $map[ $object_id ] ) ? (int) $map[ $object_id ] : null;
			$out[]     = $this->present( $object_id, $object_type, $folder_id );
		}
		return $out;
	}

	/**
	 * @param int         $object_id   Object id.
	 * @param string      $object_type Object type.
	 * @param int|null    $folder_id   Folder id or null.
	 * @return array
	 */
	private function present( $object_id, $object_type, $folder_id ) {
		$row = array(
			'object_id'   => (int) $object_id,
			'object_type' => (string) $object_type,
			'folder_id'   => null === $folder_id ? null : (int) $folder_id,
		);

		if ( null !== $this->favorites ) {
			$row['is_favorite'] = $this->favorites->is_favorite( $object_id, $object_type );
		}

		return $row;
	}

	/**
	 * The row after an assign or unassign, plus where the object was before,
	 * so the client can undo the move.
	 *
	 * @param int      $object_id          Object id.
	 * @param string   $object_type        Object type.
	 * @param int|null $folder_id          Media folder now, or null (Unfiled).
	 * @param int|null $previous_folder_id Media folder before, or null (Unfiled).
	 * @return array Present row with `previous_folder_id`.
	 */
	private function present_change( $object_id, $object_type, $folder_id, $previous_folder_id ) {
		$row                       = $this->present( $object_id, $object_type, $folder_id );
		$row['previous_folder_id'] = null === $previous_folder_id ? null : (int) $previous_folder_id;

		return $row;
	}

	/**
	 * @param string|int $folder Folder param.
	 * @return string|int
	 */
	private function normalize_folder_param( $folder ) {
		if ( is_string( $folder ) ) {
			$lower = strtolower( trim( $folder ) );
			if ( 'all' === $lower || 'uncategorized' === $lower || 'favorites' === $lower ) {
				return $lower;
			}
		}
		return (int) $folder;
	}

	/**
	 * @param string $code    Error code.
	 * @param string $message Message.
	 * @param int    $status  HTTP status.
	 * @return \WP_Error|array{code:string,message:string,data?:array}
	 */
	private function error( $code, $message, $status = 400 ) {
		if ( class_exists( '\WP_Error', false ) ) {
			return new \WP_Error( $code, $message, array( 'status' => $status ) );
		}
		return array(
			'code'    => $code,
			'message' => $message,
			'data'    => array( 'status' => $status ),
		);
	}
}
