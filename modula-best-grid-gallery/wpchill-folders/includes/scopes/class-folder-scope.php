<?php
/**
 * A folder scope (ADR 0061): one separate tree of folders for the object
 * types it holds. The library's own scope is media; hosts register others.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Scopes;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folder_Scope
 */
final class Folder_Scope {

	const MEDIA = 'media';

	/**
	 * @var string
	 */
	private $id;

	/**
	 * @var array{heading:string,all_label:string,count_label:array{singular:string,plural:string},empty_text:string,unfiled_label:string,no_folders_text:string}
	 */
	private $labels;

	/**
	 * @var string[]
	 */
	private $object_types;

	/**
	 * @var callable|null
	 */
	private $can_manage;

	/**
	 * @var callable|null
	 */
	private $can_view;

	/**
	 * @var callable|null
	 */
	private $can_move;

	/**
	 * @param string        $id           Scope id.
	 * @param array         $labels       heading, all_label, count_label (singular, plural), empty_text, unfiled_label ('' for the library's own name), no_folders_text ('' for no line).
	 * @param string[]      $object_types Object types the scope holds.
	 * @param callable|null $can_manage   `( $user )` → true when the user may manage the scope's folders.
	 * @param callable|null $can_view     `( $user )` → true when the user may read the tree and its ids.
	 * @param callable|null $can_move     `( int $object_id, string $object_type, $user )` → true when the user may move it.
	 */
	private function __construct( $id, array $labels, array $object_types, $can_manage, $can_view, $can_move ) {
		$this->id           = $id;
		$this->labels       = $labels;
		$this->object_types = $object_types;
		$this->can_manage   = $can_manage;
		$this->can_view     = $can_view;
		$this->can_move     = $can_move;
	}

	/**
	 * The library's own scope. Its access is the library capability, which the
	 * REST layer checks; it has no host callbacks.
	 *
	 * @return self
	 */
	public static function media() {
		return new self(
			self::MEDIA,
			array(
				'heading'         => '',
				'all_label'       => '',
				'count_label'     => array(
					'singular' => '',
					'plural'   => '',
				),
				'empty_text'      => '',
				'unfiled_label'   => '',
				'no_folders_text' => '',
			),
			array( 'attachment' ),
			null,
			null,
			null
		);
	}

	/**
	 * A host scope from validated parts (see Folder_Scope_Registry::register()).
	 *
	 * @param string        $id           Scope id.
	 * @param array         $labels       Labels.
	 * @param string[]      $object_types Object types.
	 * @param callable      $can_manage   Manage callback.
	 * @param callable|null $can_view     View callback; null means the manage callback.
	 * @param callable      $can_move     Per-object move callback.
	 * @return self
	 */
	public static function host( $id, array $labels, array $object_types, callable $can_manage, $can_view, callable $can_move ) {
		return new self( $id, $labels, $object_types, $can_manage, null === $can_view ? $can_manage : $can_view, $can_move );
	}

	/**
	 * @return string
	 */
	public function id() {
		return $this->id;
	}

	/**
	 * @return bool
	 */
	public function is_media() {
		return self::MEDIA === $this->id;
	}

	/**
	 * @return string[]
	 */
	public function object_types() {
		return $this->object_types;
	}

	/**
	 * @param string $object_type Object type.
	 * @return bool
	 */
	public function holds( $object_type ) {
		return in_array( (string) $object_type, $this->object_types, true );
	}

	/**
	 * The type a request means when it names none.
	 *
	 * @return string
	 */
	public function default_object_type() {
		return $this->object_types[0];
	}

	/**
	 * Whether the host lets the user create, rename, nest, reorder and delete
	 * this scope's folders and move objects into them. Media answers false:
	 * its access is the library capability, never a host callback.
	 *
	 * @param mixed $user Current user.
	 * @return bool
	 */
	public function user_can_manage( $user ) {
		return null !== $this->can_manage && true === call_user_func( $this->can_manage, $user );
	}

	/**
	 * Whether the host lets the user read the tree, counts and ids.
	 *
	 * @param mixed $user Current user.
	 * @return bool
	 */
	public function user_can_view( $user ) {
		return null !== $this->can_view && true === call_user_func( $this->can_view, $user );
	}

	/**
	 * Whether the host lets the user move this object.
	 *
	 * @param int    $object_id   Object id.
	 * @param string $object_type Object type.
	 * @param mixed  $user        Current user.
	 * @return bool
	 */
	public function user_can_move( $object_id, $object_type, $user ) {
		return null !== $this->can_move && true === call_user_func( $this->can_move, (int) $object_id, (string) $object_type, $user );
	}

	/**
	 * What the client may know: labels and types, no callbacks.
	 *
	 * `unfiledLabel` is '' when the host gave none: the organizer then says "Unfiled".
	 * `noFoldersText` is '' when the host gave none: a scope with no folders then shows no line.
	 *
	 * @return array{id:string,heading:string,allLabel:string,countLabel:array,emptyText:string,unfiledLabel:string,noFoldersText:string,objectTypes:string[]}
	 */
	public function definition() {
		return array(
			'id'            => $this->id,
			'heading'       => $this->labels['heading'],
			'allLabel'      => $this->labels['all_label'],
			'countLabel'    => $this->labels['count_label'],
			'emptyText'     => $this->labels['empty_text'],
			'unfiledLabel'  => $this->labels['unfiled_label'],
			'noFoldersText' => $this->labels['no_folders_text'],
			'objectTypes'   => $this->object_types,
		);
	}
}
