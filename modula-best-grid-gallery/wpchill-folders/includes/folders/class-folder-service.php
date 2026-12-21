<?php
/**
 * Media folder application service (REST façade).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Folders;

use WPChill\Folders\Memberships\Membership_Repository;
use WPChill\Folders\Scopes\Folder_Scope;
use WPChill\Folders\Services\Transfer_State;
use WPChill\Folders\Storage\Connection_Locations;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folder_Service
 */
final class Folder_Service {

	/**
	 * @var Folder_Repository
	 */
	private $repository;

	/**
	 * @var Membership_Repository|null
	 */
	private $memberships;

	/**
	 * Which storage connections exist: the kept reader, which holds no credential. Only a residence
	 * on a connection that exists is accepted; null when storage is not supplied.
	 *
	 * @var Connection_Locations|null
	 */
	private $connections;

	/**
	 * @var Transfer_State|null
	 */
	private $transfer_state;

	/**
	 * @var Folder_Scope
	 */
	private $scope;

	/**
	 * @param Folder_Repository          $repository     Repository.
	 * @param Membership_Repository|null $memberships    Optional membership store.
	 * @param Connection_Locations|null  $connections    Saved storage connections; null when storage is not supplied.
	 * @param Transfer_State|null        $transfer_state The registered transfer state; null when none runs transfers.
	 */
	public function __construct(
		Folder_Repository $repository,
		?Membership_Repository $memberships = null,
		?Connection_Locations $connections = null,
		?Transfer_State $transfer_state = null
	) {
		$this->repository     = $repository;
		$this->memberships    = $memberships;
		$this->connections    = $connections;
		$this->transfer_state = $transfer_state;
		$this->scope          = Folder_Scope::media();
	}

	/**
	 * The same service for a host scope's tree. A host scope is local only:
	 * no storage connection, no folder transfer.
	 *
	 * @param Folder_Scope $scope Folder scope.
	 * @return self
	 */
	public function for_scope( Folder_Scope $scope ) {
		if ( $scope->is_media() ) {
			return $this;
		}
		$scoped                 = clone $this;
		$scoped->scope          = $scope;
		$scoped->repository     = $this->repository->for_scope( $scope->id() );
		$scoped->connections    = null;
		$scoped->transfer_state = null;
		return $scoped;
	}

	/**
	 * @param int $id Folder id.
	 * @return array|null Presented folder, or null.
	 */
	public function find( $id ) {
		$row = $this->repository->find( (int) $id );
		return null === $row ? null : $this->present( $row );
	}

	/**
	 * @param array $row Presented or raw folder row.
	 * @return bool
	 */
	public function has_storage_residence( array $row ) {
		$connection_id = isset( $row['connection_id'] ) ? trim( (string) $row['connection_id'] ) : '';
		$remote_prefix = isset( $row['remote_prefix'] ) ? trim( (string) $row['remote_prefix'] ) : '';
		return '' !== $connection_id && '' !== $remote_prefix;
	}

	/**
	 * Flip or clear folder residence (a folder transfer, once its members allow it).
	 *
	 * @param int         $id          Folder id.
	 * @param array       $input       connection_id, remote_prefix, optional parent_id.
	 * @param string|null $transfer_id The transfer giving its folders their residence; only the one the
	 *                                 registered transfer state names as running passes its own lock.
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function set_residence( $id, array $input, $transfer_id = null ) {
		$unsupported = $this->media_only_error();
		if ( null !== $unsupported ) {
			return $unsupported;
		}

		$id = (int) $id;
		if ( null === $this->repository->find( $id ) ) {
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		// The running transfer, as the registered transfer state names it, moves its own folders when
		// their members are where the residence says.
		$own    = null !== $transfer_id && null !== $this->transfer_state
			&& (string) $transfer_id === $this->transfer_state->active_transfer_id();
		$locked = $own ? null : $this->locked_error( $id );
		if ( null !== $locked ) {
			return $locked;
		}

		$connection_id = array_key_exists( 'connection_id', $input ) ? $input['connection_id'] : null;
		$remote_prefix = array_key_exists( 'remote_prefix', $input ) ? $input['remote_prefix'] : null;

		$data = array(
			'connection_id' => null === $connection_id || '' === (string) $connection_id ? null : (string) $connection_id,
			'remote_prefix' => null === $remote_prefix || '' === (string) $remote_prefix ? null : (string) $remote_prefix,
		);

		if ( array_key_exists( 'parent_id', $input ) ) {
			$parent_id = $this->normalize_parent_id( $input['parent_id'] );
			if ( is_array( $parent_id ) || ( is_object( $parent_id ) && is_a( $parent_id, 'WP_Error' ) ) ) {
				return $parent_id;
			}
			$data['parent_id'] = $parent_id;
		}

		$updated = $this->repository->update( $id, $data );
		if ( null === $updated ) {
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		return $this->present( $updated );
	}

	/**
	 * @param array $input Input with name and optional parent_id, menu_order, connection_id, remote_prefix.
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function create( array $input ) {
		$name = isset( $input['name'] ) ? trim( (string) $input['name'] ) : '';
		if ( '' === $name ) {
			return $this->error( 'wpchill_folders_invalid_name', 'Media folder name is required.' );
		}

		if ( ! $this->scope->is_media() && $this->asks_for_residence( $input ) ) {
			return $this->error(
				'wpchill_folders_scope_local_only',
				__( 'Folders in this scope stay local: they cannot use a storage connection.', 'modula-best-grid-gallery' )
			);
		}

		$parent_id = $this->normalize_parent_id(
			array_key_exists( 'parent_id', $input ) ? $input['parent_id'] : null
		);
		if ( is_array( $parent_id ) || ( is_object( $parent_id ) && is_a( $parent_id, 'WP_Error' ) ) ) {
			return $parent_id;
		}

		$slug = function_exists( 'sanitize_title' ) ? sanitize_title( $name ) : strtolower( $name );
		if ( '' === $slug ) {
			$slug = 'folder';
		}

		$parent_row = null;
		if ( null !== $parent_id ) {
			$parent_row = $this->present( $this->repository->find( $parent_id ) );
		}

		$residence = $this->normalize_create_residence( $input, $slug, $parent_row );
		if ( is_array( $residence ) && isset( $residence['code'], $residence['message'] ) ) {
			return $residence;
		}
		if ( is_object( $residence ) && is_a( $residence, 'WP_Error' ) ) {
			return $residence;
		}

		if ( null !== $residence['connection_id'] && empty( $residence['inherited_from_parent'] ) ) {
			$parent_id = null;
		}

		$row = $this->repository->insert(
			array(
				'name'          => $name,
				'slug'          => $slug,
				'parent_id'     => $parent_id,
				'menu_order'    => isset( $input['menu_order'] ) ? (int) $input['menu_order'] : 0,
				'owner_user_id' => null,
				'connection_id' => $residence['connection_id'],
				'remote_prefix' => $residence['remote_prefix'],
			)
		);

		return $this->present( $row );
	}

	/**
	 * @return array[]
	 */
	public function list_flat() {
		$out = array();
		foreach ( $this->repository->all_flat() as $row ) {
			$out[] = $this->present( $row );
		}
		return $out;
	}

	/**
	 * @return array[]
	 */
	public function list_tree() {
		$by_parent = array();
		foreach ( $this->repository->all_flat() as $row ) {
			$presented = $this->present( $row );
			if ( $this->has_storage_residence( $presented ) ) {
				continue;
			}
			$key = null === $presented['parent_id'] ? 0 : (int) $presented['parent_id'];
			if ( ! isset( $by_parent[ $key ] ) ) {
				$by_parent[ $key ] = array();
			}
			$by_parent[ $key ][] = $presented;
		}

		return $this->build_tree_nodes( $by_parent, 0 );
	}

	/**
	 * Media folders with storage residence on this connection.
	 *
	 * @param string $connection_id Storage connection id.
	 * @return array[]
	 */
	public function list_for_connection( $connection_id ) {
		$connection_id = (string) $connection_id;
		$out           = array();
		foreach ( $this->repository->all_flat() as $row ) {
			$presented = $this->present( $row );
			if ( $connection_id === (string) $presented['connection_id'] ) {
				$out[] = $presented;
			}
		}
		return $out;
	}

	/**
	 * @param int    $id   Folder id.
	 * @param string $name New name.
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function rename( $id, $name ) {
		return $this->update( $id, array( 'name' => $name ) );
	}

	/**
	 * @param int   $id    Folder id.
	 * @param array $input Fields to update: name, parent_id, menu_order.
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function update( $id, array $input ) {
		$id = (int) $id;

		$existing = $this->repository->find( $id );
		if ( null === $existing ) {
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		$locked = $this->locked_error( $id );
		if ( null !== $locked ) {
			return $locked;
		}

		$data = array();

		if ( array_key_exists( 'name', $input ) ) {
			$name = trim( (string) $input['name'] );
			if ( '' === $name ) {
				return $this->error( 'wpchill_folders_invalid_name', 'Media folder name is required.' );
			}
			$data['name'] = $name;
			$slug         = function_exists( 'sanitize_title' ) ? sanitize_title( $name ) : strtolower( $name );
			if ( '' === $slug ) {
				$slug = 'folder';
			}
			$data['slug'] = $slug;
		}

		if ( array_key_exists( 'parent_id', $input ) ) {
			$parent_id = $this->normalize_parent_id( $input['parent_id'] );
			if ( is_array( $parent_id ) || ( is_object( $parent_id ) && is_a( $parent_id, 'WP_Error' ) ) ) {
				return $parent_id;
			}
			if ( (int) $id === (int) $parent_id ) {
				return $this->error( 'wpchill_folders_invalid_parent', 'A media folder cannot be its own parent.' );
			}
			if ( null !== $parent_id && $this->is_descendant( (int) $parent_id, $id ) ) {
				return $this->error( 'wpchill_folders_cycle', 'Cannot move a media folder into one of its descendants.' );
			}
			$data['parent_id'] = $parent_id;
		}

		if ( array_key_exists( 'menu_order', $input ) ) {
			$data['menu_order'] = (int) $input['menu_order'];
		}

		if ( empty( $data ) ) {
			return $this->present( $existing );
		}

		$updated = $this->repository->update( $id, $data );
		if ( null === $updated ) {
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		return $this->present( $updated );
	}

	/**
	 * Set or clear a media folder colour. Empty clears it.
	 *
	 * @param int        $id    Folder id.
	 * @param string|null $color Palette colour, or empty to clear.
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function set_color( $id, $color ) {
		$unsupported = $this->media_only_error();
		if ( null !== $unsupported ) {
			return $unsupported;
		}

		$id = (int) $id;
		if ( null === $this->repository->find( $id ) ) {
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		$locked = $this->locked_error( $id );
		if ( null !== $locked ) {
			return $locked;
		}

		$sanitized = Folder_Color::sanitize( $color, true );
		if ( is_array( $sanitized ) || ( is_object( $sanitized ) && is_a( $sanitized, 'WP_Error' ) ) ) {
			return $sanitized;
		}

		$updated = $this->repository->update( $id, array( 'color' => $sanitized ) );
		if ( null === $updated ) {
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		return $this->present( $updated );
	}

	/**
	 * Copy a media folder subtree: structure, colours, and memberships.
	 *
	 * The copy is local (no folder residence). Membership rows are mirrored
	 * onto the new folders. assign() still replaces every membership for an object.
	 *
	 * @param int $id Root media folder id.
	 * @return array|\WP_Error|array{code:string,message:string}
	 */
	public function duplicate_tree( $id ) {
		$unsupported = $this->media_only_error();
		if ( null !== $unsupported ) {
			return $unsupported;
		}

		$id   = (int) $id;
		$root = $this->repository->find( $id );
		if ( null === $root ) {
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		$ids = $this->subtree_preorder( $id );
		foreach ( $ids as $folder_id ) {
			$locked = $this->locked_error( (int) $folder_id );
			if ( null !== $locked ) {
				return $locked;
			}
		}

		$map      = array();
		$new_root = null;
		foreach ( $ids as $folder_id ) {
			$row     = $this->present( $this->repository->find( (int) $folder_id ) );
			$is_root = (int) $folder_id === $id;
			$name    = $is_root ? $row['name'] . ' ' . __( 'copy', 'modula-best-grid-gallery' ) : $row['name'];
			$slug    = function_exists( 'sanitize_title' ) ? sanitize_title( $name ) : strtolower( $name );
			if ( '' === $slug ) {
				$slug = 'folder';
			}

			if ( $is_root ) {
				$parent_id = $row['parent_id'];
			} else {
				$source_parent = $row['parent_id'];
				$parent_id     = null !== $source_parent && isset( $map[ (int) $source_parent ] )
					? (int) $map[ (int) $source_parent ]
					: null;
			}

			$inserted = $this->repository->insert(
				array(
					'name'          => $name,
					'slug'          => $slug,
					'parent_id'     => $parent_id,
					'menu_order'    => (int) $row['menu_order'],
					'owner_user_id' => null,
					'connection_id' => null,
					'remote_prefix' => null,
					'color'         => $row['color'],
				)
			);
			$map[ (int) $folder_id ] = (int) $inserted['id'];
			if ( $is_root ) {
				$new_root = $inserted;
			}
			if ( null !== $this->memberships ) {
				$this->memberships->copy_members( (int) $folder_id, (int) $inserted['id'] );
			}
		}

		return $this->present( $new_root );
	}

	/**
	 * Delete a folder and its subfolders; their objects return to Unfiled.
	 *
	 * In a host scope the user must be allowed to move every object filed in
	 * the subtree, trashed ones included (deleting the folder unfiles them
	 * too); otherwise nothing is written and the answer says how many they may
	 * not move (`data.refused`). Media keeps the library capability its route
	 * checks.
	 *
	 * @param int        $id   Folder id.
	 * @param mixed|null $user User the host is asked about; null means the current user.
	 * @return true|\WP_Error|array{code:string,message:string}
	 */
	public function delete( $id, $user = null ) {
		$id  = (int) $id;
		$row = $this->repository->find( $id );
		if ( null === $row ) {
			return $this->error( 'wpchill_folders_not_found', 'Media folder not found.', 404 );
		}

		$locked = $this->locked_error( $id );
		if ( null !== $locked ) {
			return $locked;
		}

		$ids = $this->subtree_ids( $id );

		foreach ( $ids as $folder_id ) {
			$child_locked = $this->locked_error( (int) $folder_id );
			if ( null !== $child_locked ) {
				return $child_locked;
			}
		}

		$refused = $this->count_objects_user_may_not_move( $ids, $user );
		if ( $refused > 0 ) {
			return $this->delete_forbidden_error( (string) $row['name'], $refused );
		}

		foreach ( $ids as $folder_id ) {
			// The folder row first: an assign racing this delete inserts only
			// while the folder row exists, so its row is either cleared next
			// or never written.
			$this->repository->delete( (int) $folder_id );
			if ( null !== $this->memberships ) {
				$this->memberships->clear_for_folder( (int) $folder_id );
			}
		}

		return true;
	}

	/**
	 * How many objects filed in these folders the host refuses to let the
	 * user move. One membership read per object type of the scope; the host
	 * is asked about each filed object. Media asks nothing (0).
	 *
	 * @param int[]      $folder_ids Folders of one subtree.
	 * @param mixed|null $user       User the host is asked about; null means the current user.
	 * @return int
	 */
	private function count_objects_user_may_not_move( array $folder_ids, $user ) {
		if ( $this->scope->is_media() || null === $this->memberships ) {
			return 0;
		}
		$user    = null === $user ? wp_get_current_user() : $user;
		$refused = 0;
		foreach ( $this->scope->object_types() as $object_type ) {
			foreach ( $this->memberships->object_ids_in_folders( $folder_ids, $object_type ) as $object_ids ) {
				foreach ( $object_ids as $object_id ) {
					if ( ! $this->scope->user_can_move( (int) $object_id, $object_type, $user ) ) {
						++$refused;
					}
				}
			}
		}
		return $refused;
	}

	/**
	 * @param string $name    Folder name.
	 * @param int    $refused Objects the user may not move.
	 * @return \WP_Error|array{code:string,message:string,data?:array}
	 */
	private function delete_forbidden_error( $name, $refused ) {
		$definition = $this->scope->definition();
		$message    = sprintf(
			/* translators: 1: folder name, 2: how many objects, 3: what the scope holds, plural ("books"). */
			__( '“%1$s” was not deleted: you may not move %2$d of the %3$s filed in it or its subfolders.', 'modula-best-grid-gallery' ),
			$name,
			$refused,
			$definition['countLabel']['plural']
		);
		$data = array(
			'status'  => 403,
			'refused' => $refused,
		);
		if ( class_exists( '\WP_Error', false ) ) {
			return new \WP_Error( 'wpchill_folders_delete_forbidden', $message, $data );
		}
		return array(
			'code'    => 'wpchill_folders_delete_forbidden',
			'message' => $message,
			'data'    => $data,
		);
	}

	/**
	 * IDs affected by subtree deletion, including the root. No writes.
	 * Hosts may authorize this scope before invoking delete().
	 *
	 * @param int $id Root media folder id.
	 * @return int[]
	 */
	public function subtree_ids( $id ) {
		$ids = $this->collect_descendant_ids( (int) $id );
		$ids[] = (int) $id;
		return $ids;
	}

	/**
	 * Depth-first list of descendant folder ids (not including $id).
	 *
	 * @param int $id Folder id.
	 * @return int[]
	 */
	private function collect_descendant_ids( $id ) {
		$id        = (int) $id;
		$by_parent = array();
		foreach ( $this->repository->all_flat() as $row ) {
			$parent_key = null === $row['parent_id'] || '' === $row['parent_id'] ? 0 : (int) $row['parent_id'];
			if ( ! isset( $by_parent[ $parent_key ] ) ) {
				$by_parent[ $parent_key ] = array();
			}
			$by_parent[ $parent_key ][] = (int) $row['id'];
		}

		$out   = array();
		$stack = isset( $by_parent[ $id ] ) ? $by_parent[ $id ] : array();
		while ( ! empty( $stack ) ) {
			$current = (int) array_pop( $stack );
			$out[]   = $current;
			if ( isset( $by_parent[ $current ] ) ) {
				foreach ( $by_parent[ $current ] as $child_id ) {
					$stack[] = (int) $child_id;
				}
			}
		}

		return $out;
	}

	/**
	 * Parent-before-child ids for a media folder subtree, including $id.
	 *
	 * @param int $id Root folder id.
	 * @return int[]
	 */
	private function subtree_preorder( $id ) {
		$by_parent = array();
		foreach ( $this->repository->all_flat() as $row ) {
			$parent_key = null === $row['parent_id'] || '' === $row['parent_id'] ? 0 : (int) $row['parent_id'];
			if ( ! isset( $by_parent[ $parent_key ] ) ) {
				$by_parent[ $parent_key ] = array();
			}
			$by_parent[ $parent_key ][] = (int) $row['id'];
		}

		$out   = array();
		$queue = array( (int) $id );
		while ( ! empty( $queue ) ) {
			$current = (int) array_shift( $queue );
			$out[]   = $current;
			if ( isset( $by_parent[ $current ] ) ) {
				foreach ( $by_parent[ $current ] as $child_id ) {
					$queue[] = (int) $child_id;
				}
			}
		}

		return $out;
	}

	/**
	 * @param array $row Raw row.
	 * @return array
	 */
	private function present( array $row ) {
		$connection_id = isset( $row['connection_id'] ) ? trim( (string) $row['connection_id'] ) : '';
		$remote_prefix = isset( $row['remote_prefix'] ) ? trim( (string) $row['remote_prefix'] ) : '';

		$color = isset( $row['color'] ) ? trim( (string) $row['color'] ) : '';

		$presented = array(
			'id'            => (int) $row['id'],
			'name'          => (string) $row['name'],
			'slug'          => (string) $row['slug'],
			'parent_id'     => null === $row['parent_id'] || '' === $row['parent_id'] ? null : (int) $row['parent_id'],
			'menu_order'    => (int) $row['menu_order'],
			'owner_user_id' => null === $row['owner_user_id'] || '' === $row['owner_user_id'] ? null : (int) $row['owner_user_id'],
			'connection_id' => '' === $connection_id ? null : $connection_id,
			'remote_prefix' => '' === $remote_prefix ? null : $remote_prefix,
			'color'         => '' === $color ? null : $color,
		);
		if ( null !== $this->transfer_state ) {
			$presented['transfer_incomplete'] = $this->incomplete_transfer( (int) $row['id'] );
		}
		return $presented;
	}

	/**
	 * A folder's residence says where its members are only once a transfer of it ends with every member
	 * moved; until then the folder carries the unfinished transfer.
	 *
	 * @param int $folder_id Media folder id.
	 * @return array{type:string,transfer_id:string}|null The transfer that did not end with every member
	 *         moved (folder_offload or folder_onload), or null.
	 */
	private function incomplete_transfer( $folder_id ) {
		$marker = $this->transfer_state->incomplete_folders()[ $folder_id ] ?? null;
		if ( ! is_array( $marker ) ) {
			return null;
		}
		return array(
			'type'        => (string) $marker['type'],
			'transfer_id' => (string) $marker['transfer_id'],
		);
	}

	/**
	 * @param int $folder_id Media folder id.
	 * @return \WP_Error|array{code:string,message:string}|null
	 */
	private function locked_error( $folder_id ) {
		if ( null === $this->transfer_state || ! $this->transfer_state->is_folder_locked( (int) $folder_id ) ) {
			return null;
		}
		return $this->error(
			'wpchill_folders_folder_locked',
			__( 'This media folder is locked while a folder transfer is running.', 'modula-best-grid-gallery' ),
			409
		);
	}

	/**
	 * Colors, tree copy and storage residence are media's. A tree copy would
	 * also file an object in two folders of one scope.
	 *
	 * @return \WP_Error|array{code:string,message:string}|null
	 */
	private function media_only_error() {
		if ( $this->scope->is_media() ) {
			return null;
		}
		return $this->error(
			'wpchill_folders_scope_unsupported',
			__( 'This folder action is only available for media folders.', 'modula-best-grid-gallery' )
		);
	}

	/**
	 * @param array $input Create input.
	 * @return bool Whether it names a storage connection or a remote prefix.
	 */
	private function asks_for_residence( array $input ) {
		foreach ( array( 'connection_id', 'remote_prefix' ) as $key ) {
			if ( isset( $input[ $key ] ) && '' !== trim( (string) $input[ $key ] ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * @param array      $input      Create input.
	 * @param string     $slug       Folder slug.
	 * @param array|null $parent_row Presented parent row when creating under a parent.
	 * @return array{connection_id:?string,remote_prefix:?string,inherited_from_parent?:bool}|\WP_Error|array{code:string,message:string}
	 */
	private function normalize_create_residence( array $input, $slug, $parent_row = null ) {
		$connection_id = isset( $input['connection_id'] ) ? trim( (string) $input['connection_id'] ) : '';
		$remote_prefix_input = isset( $input['remote_prefix'] ) ? trim( (string) $input['remote_prefix'] ) : '';

		if ( '' === $connection_id ) {
			if ( '' !== $remote_prefix_input ) {
				return $this->error(
					'wpchill_folders_invalid_residence',
					__( 'A remote prefix requires a storage connection.', 'modula-best-grid-gallery' )
				);
			}
			if ( is_array( $parent_row ) && $this->has_storage_residence( $parent_row ) ) {
				$parent_prefix = (string) $parent_row['remote_prefix'];
				$remote_prefix = $parent_prefix . (string) $slug . '/';
				$taken         = $this->residence_taken( (string) $parent_row['connection_id'], $remote_prefix );
				if ( null !== $taken ) {
					return $taken;
				}
				return array(
					'connection_id'         => (string) $parent_row['connection_id'],
					'remote_prefix'         => $remote_prefix,
					'inherited_from_parent' => true,
				);
			}

			return array(
				'connection_id' => null,
				'remote_prefix' => null,
			);
		}

		if ( null === $this->connections || null === $this->connections->find( $connection_id ) ) {
			return $this->error( 'wpchill_folders_connection_not_found', __( 'Storage connection not found.', 'modula-best-grid-gallery' ), 404 );
		}

		if ( '' !== $remote_prefix_input ) {
			$remote_prefix = $this->normalize_remote_prefix( $remote_prefix_input );
			if ( is_array( $remote_prefix ) || ( is_object( $remote_prefix ) && is_a( $remote_prefix, 'WP_Error' ) ) ) {
				return $remote_prefix;
			}
		} else {
			$remote_prefix = (string) $slug . '/';
		}

		$taken = $this->residence_taken( $connection_id, $remote_prefix );
		if ( null !== $taken ) {
			return $taken;
		}

		return array(
			'connection_id' => $connection_id,
			'remote_prefix' => $remote_prefix,
		);
	}

	/**
	 * @param string $connection_id Storage connection id.
	 * @param string $remote_prefix Remote prefix.
	 * @return array{code:string,message:string}|\WP_Error|null
	 */
	private function residence_taken( $connection_id, $remote_prefix ) {
		foreach ( $this->repository->all_flat() as $row ) {
			$presented = $this->present( $row );
			if ( (string) $connection_id === (string) $presented['connection_id'] && (string) $remote_prefix === (string) $presented['remote_prefix'] ) {
				return $this->error( 'wpchill_folders_residence_taken', __( 'A media folder already has that remote prefix on this storage connection.', 'modula-best-grid-gallery' ) );
			}
		}
		return null;
	}

	/**
	 * @param string $prefix Raw remote prefix.
	 * @return string|array{code:string,message:string}|\WP_Error
	 */
	private function normalize_remote_prefix( $prefix ) {
		$prefix = trim( str_replace( '\\', '/', (string) $prefix ), '/' );
		if ( '' === $prefix || false !== strpos( $prefix, '//' ) ) {
			return $this->error( 'wpchill_folders_invalid_prefix', __( 'Remote prefix is invalid.', 'modula-best-grid-gallery' ) );
		}
		$segments = explode( '/', $prefix );
		foreach ( $segments as $segment ) {
			if ( '' === $segment || '.' === $segment || '..' === $segment ) {
				return $this->error( 'wpchill_folders_invalid_prefix', __( 'Remote prefix is invalid.', 'modula-best-grid-gallery' ) );
			}
		}
		return $prefix . '/';
	}

	/**
	 * @param array<int, array[]> $by_parent Children grouped by parent id (0 = root).
	 * @param int                 $parent_id Parent id for this level (0 = root).
	 * @return array[]
	 */
	private function build_tree_nodes( array $by_parent, $parent_id ) {
		if ( ! isset( $by_parent[ $parent_id ] ) ) {
			return array();
		}

		$nodes = $by_parent[ $parent_id ];
		usort(
			$nodes,
			static function ( $a, $b ) {
				$order = ( (int) $a['menu_order'] ) <=> ( (int) $b['menu_order'] );
				if ( 0 !== $order ) {
					return $order;
				}
				return ( (int) $a['id'] ) <=> ( (int) $b['id'] );
			}
		);

		$tree = array();
		foreach ( $nodes as $node ) {
			$node['children'] = $this->build_tree_nodes( $by_parent, (int) $node['id'] );
			$tree[]           = $node;
		}

		return $tree;
	}

	/**
	 * @param mixed $parent_id Raw parent id.
	 * @return int|null|\WP_Error|array{code:string,message:string}
	 */
	private function normalize_parent_id( $parent_id ) {
		if ( null === $parent_id || '' === $parent_id || 0 === (int) $parent_id ) {
			return null;
		}

		$parent_id = (int) $parent_id;
		if ( null === $this->repository->find( $parent_id ) ) {
			return $this->error( 'wpchill_folders_invalid_parent', 'Parent media folder not found.', 404 );
		}

		return $parent_id;
	}

	/**
	 * Whether $candidate_id is a descendant of $ancestor_id.
	 *
	 * @param int $candidate_id Possible descendant.
	 * @param int $ancestor_id  Possible ancestor.
	 * @return bool
	 */
	private function is_descendant( $candidate_id, $ancestor_id ) {
		$by_id = array();
		foreach ( $this->repository->all_flat() as $row ) {
			$by_id[ (int) $row['id'] ] = null === $row['parent_id'] || '' === $row['parent_id'] ? null : (int) $row['parent_id'];
		}

		$current = $candidate_id;
		while ( null !== $current && array_key_exists( $current, $by_id ) ) {
			if ( (int) $ancestor_id === (int) $current ) {
				return true;
			}
			$current = $by_id[ $current ];
		}

		return false;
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
