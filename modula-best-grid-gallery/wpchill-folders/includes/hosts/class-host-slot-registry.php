<?php
/**
 * What a host plugin registers in the library's host slots: host sections
 * in a folder scope's sidebar (the Media Library's for the media scope) and
 * host notes (under a thumbnail, in the header above the grid). The library
 * shows them without knowing what they are.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Hosts;

use WPChill\Folders\Rest\Folder_Scopes;
use WPChill\Folders\Scopes\Folder_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * Class Host_Slot_Registry
 */
final class Host_Slot_Registry {

	const NOTE_THUMBNAIL = 'thumbnail';
	const NOTE_HEADER    = 'header';

	// Callbacks of a working section in the media scope: required ones first.
	const REQUIRED_CALLBACKS = array( 'rows', 'row' );
	const OPTIONAL_CALLBACKS = array( 'add', 'remove', 'undo', 'search' );

	// In a host's scope the library shows no grid or cards for a row and
	// takes no files, so a section only lists (and searches) its rows, and
	// may say how many it holds when its default list is bounded.
	const SCOPED_REQUIRED_CALLBACKS = array( 'rows' );
	const SCOPED_OPTIONAL_CALLBACKS = array( 'search', 'total' );

	/**
	 * Sections by scope id, then by section id, in registration order. A
	 * second registration of an id in the same scope replaces the first in
	 * its place.
	 *
	 * @var array<string, array<string, array>>
	 */
	private $sections = array();

	/**
	 * Note callbacks by slot, then by note id.
	 *
	 * @var array<string, array<string, callable>>
	 */
	private $notes = array(
		self::NOTE_THUMBNAIL => array(),
		self::NOTE_HEADER    => array(),
	);

	/**
	 * Public projection by scope id, built once after each registration change.
	 *
	 * @var array<string, array[]>
	 */
	private $definitions = array();

	/**
	 * @param array $section {
	 *     @type string   $scope        Folder scope whose sidebar shows it (`sanitize_key`); default `media`,
	 *                                  the Media Library sidebar. In another scope only `rows`, `search`,
	 *                                  `total` and `object_rows` are taken: choosing a row is reported to
	 *                                  the host, which lists it.
	 *     @type bool     $object_rows  Another scope only: each row is one of the scope's objects and its
	 *                                  id is the object id, so a user who manages the scope's folders can
	 *                                  drag the row onto a folder or Unfiled to move that object.
	 *     @type callable $total        Another scope only: `( $user )` → int, how many rows the section
	 *                                  holds when `rows` returns a bounded part of them. Optional.
	 *     @type string   $id           Section id (`sanitize_key`); registering it again in its scope replaces it.
	 *     @type string   $label        Heading ("Shelves").
	 *     @type string   $tag          The host's name, shown in the heading.
	 *     @type bool     $locked       Shown with a plan pill, no rows; opens `upsell_url`. Takes no callbacks.
	 *     @type string   $plan         Plan pill of a locked section (default "PRO").
	 *     @type string   $upsell_url   Where a locked section leads.
	 *     @type string   $description  A locked section's line under its heading: what the paid version adds.
	 *                                  Optional; plain text. An unlocked section ignores it.
	 *     @type string   $add_label    Selection bar label for add ("Add to shelf").
	 *     @type string   $remove_label Selection bar label for remove ("Remove from shelf").
	 *     @type string   $search_label Name and placeholder of the section's search field ("Search shelves");
	 *                                  defaults to "Search {label}". Only used when `search` exists.
	 *     @type callable $rows         `( $user )` → rows array or WP_Error: the default list. Required unless locked.
	 *     @type callable $search       `( string $search, $user )` → rows array or WP_Error. Optional; without it
	 *                                  the section has no search field. `$search` is trimmed, never empty, at most
	 *                                  100 characters. Same row shape as `rows`, plus `match` (default true): false
	 *                                  on a row kept only as the ancestor of a match. Keep the result bounded.
	 *     @type callable $row          `( string $row_id, $user )` → selected row array, null, or WP_Error. Required unless locked.
	 *                                  The row: `kind` and `title` (required), `tone`, `note`, `link`, then either
	 *                                  `object_ids` (grid order) and `removable`, or `cards` and `count_label`
	 *                                  (`singular` and `plural`: what the cards are, for the header's count).
	 *     @type callable $add          `( string $row_id, int[] $object_ids, $user )` → result array or WP_Error. Optional.
	 *     @type callable $remove       Same shape as add. Optional.
	 *     @type callable $undo         `( string $row_id, string $token, $user )` → result array or WP_Error. Optional.
	 *                                  The token is the `undo` an add or remove returned, sent back by the
	 *                                  browser: validate it and check the user again. A token is 1–200
	 *                                  letters, digits, `.`, `_`, `:` or `-`; an add or remove whose `undo`
	 *                                  has another shape offers no Undo.
	 * }
	 *
	 * Every callback gets the current user; the library has checked only its own capability, so
	 * a callback checks the user against each of its objects. A `WP_Error` (with a `status` in its
	 * data) reaches the client as that error.
	 * @return bool True when registered.
	 */
	public function register_section( array $section ) {
		$id    = sanitize_key( isset( $section['id'] ) ? (string) $section['id'] : '' );
		$label = isset( $section['label'] ) ? trim( (string) $section['label'] ) : '';
		if ( '' === $id || '' === $label ) {
			return false;
		}

		$scope     = Folder_Scopes::scope_id( isset( $section['scope'] ) ? sanitize_key( (string) $section['scope'] ) : '' );
		$locked    = ! empty( $section['locked'] );
		$callbacks = $locked ? array() : self::section_callbacks( $section, Folder_Scope::MEDIA === $scope );
		if ( null === $callbacks ) {
			return false;
		}

		$this->sections[ $scope ][ $id ] = array(
			'scope'        => $scope,
			'id'           => $id,
			'label'        => $label,
			// The Media Library's rows are never its objects: they take files.
			'object_rows'  => ! $locked && Folder_Scope::MEDIA !== $scope && ! empty( $section['object_rows'] ),
			'tag'          => isset( $section['tag'] ) ? (string) $section['tag'] : '',
			'locked'       => $locked,
			'plan'         => $locked ? self::plan_label( $section ) : '',
			'upsell_url'   => $locked && isset( $section['upsell_url'] ) ? Host_Slot_Service::url( $section['upsell_url'] ) : '',
			'description'  => $locked && isset( $section['description'] ) ? trim( (string) $section['description'] ) : '',
			'add_label'    => isset( $callbacks['add'] ) ? self::label( $section, 'add_label' ) : '',
			'remove_label' => isset( $callbacks['remove'] ) ? self::label( $section, 'remove_label' ) : '',
			'search_label' => isset( $callbacks['search'] ) ? self::search_label( $section, $label ) : '',
			'callbacks'    => $callbacks,
		);
		unset( $this->definitions[ $scope ] );

		return true;
	}

	/**
	 * @param array $note {
	 *     @type string   $id       Note id; registering it again replaces it.
	 *     @type string   $slot     `thumbnail` or `header`.
	 *     @type callable $callback Thumbnail: `( int[] $object_ids, $user )` → `[ object_id => text ]` or WP_Error.
	 *                              Header: `( int $folder_id, $user )` → `{ text, action? }`, null, or WP_Error.
	 * }
	 * @return bool True when registered.
	 */
	public function register_note( array $note ) {
		$id   = sanitize_key( isset( $note['id'] ) ? (string) $note['id'] : '' );
		$slot = isset( $note['slot'] ) ? (string) $note['slot'] : '';
		if ( '' === $id || ! isset( $this->notes[ $slot ] ) ) {
			return false;
		}
		if ( ! isset( $note['callback'] ) || ! is_callable( $note['callback'] ) ) {
			return false;
		}

		$this->notes[ $slot ][ $id ] = $note['callback'];
		return true;
	}

	/**
	 * What the client may know about each section of a scope: no callbacks.
	 *
	 * @param string $scope Folder scope id; default the media scope.
	 * @return array[] `{ id, label, tag, locked, plan, upsellUrl, canAdd, canRemove, addLabel, removeLabel, canSearch, searchLabel }`;
	 *                 outside the media scope each also names its `scope`, which the client sends back with its requests,
	 *                 and a section of the scope's objects has `objectRows` true.
	 */
	public function definitions( $scope = Folder_Scope::MEDIA ) {
		$scope = Folder_Scopes::scope_id( $scope );
		if ( isset( $this->definitions[ $scope ] ) ) {
			return $this->definitions[ $scope ];
		}

		$definitions = array();
		$sections    = isset( $this->sections[ $scope ] ) ? $this->sections[ $scope ] : array();
		foreach ( $sections as $section ) {
			$definitions[] = self::definition( $section );
		}
		$this->definitions[ $scope ] = $definitions;
		return $definitions;
	}

	/**
	 * @param array $section Registered section.
	 * @return array Its public projection.
	 */
	private static function definition( array $section ) {
		$definition = array(
			'id'          => $section['id'],
			'label'       => $section['label'],
			'tag'         => $section['tag'],
			'locked'      => $section['locked'],
			'plan'        => $section['plan'],
			'upsellUrl'   => $section['upsell_url'],
			'canAdd'      => isset( $section['callbacks']['add'] ),
			'canRemove'   => isset( $section['callbacks']['remove'] ),
			'addLabel'    => $section['add_label'],
			'removeLabel' => $section['remove_label'],
			'canSearch'   => isset( $section['callbacks']['search'] ),
			'searchLabel' => $section['search_label'],
		);
		// The media scope is the default of every request, so its sections keep the shape they always had.
		if ( Folder_Scope::MEDIA !== $section['scope'] ) {
			$definition['scope'] = $section['scope'];
		}
		if ( $section['object_rows'] ) {
			$definition['objectRows'] = true;
		}
		// Optional (paid-code-to-pro 41), so a section without one keeps its shape too.
		if ( '' !== $section['description'] ) {
			$definition['description'] = $section['description'];
		}
		return $definition;
	}

	/**
	 * @param string $id    Section id.
	 * @param string $scope Folder scope id; default the media scope.
	 * @return array|null The section registered in that scope, callbacks included.
	 */
	public function section( $id, $scope = Folder_Scope::MEDIA ) {
		$id    = sanitize_key( (string) $id );
		$scope = Folder_Scopes::scope_id( $scope );
		return isset( $this->sections[ $scope ][ $id ] ) ? $this->sections[ $scope ][ $id ] : null;
	}

	/**
	 * @param string $slot `thumbnail` or `header`.
	 * @return callable[] Its note callbacks in registration order.
	 */
	public function notes( $slot ) {
		return isset( $this->notes[ $slot ] ) ? array_values( $this->notes[ $slot ] ) : array();
	}

	/**
	 * @return array{thumbnail: bool, header: bool} Which note slots have a host.
	 */
	public function note_slots() {
		return array(
			self::NOTE_THUMBNAIL => array() !== $this->notes[ self::NOTE_THUMBNAIL ],
			self::NOTE_HEADER    => array() !== $this->notes[ self::NOTE_HEADER ],
		);
	}

	/**
	 * @param array $section  Registration.
	 * @param bool  $in_media The section is the Media Library's (media scope).
	 * @return array<string, callable>|null The callbacks its scope takes, or null when a required one is missing or one is not callable.
	 */
	private static function section_callbacks( array $section, $in_media ) {
		$required  = $in_media ? self::REQUIRED_CALLBACKS : self::SCOPED_REQUIRED_CALLBACKS;
		$optional  = $in_media ? self::OPTIONAL_CALLBACKS : self::SCOPED_OPTIONAL_CALLBACKS;
		$callbacks = array();
		foreach ( array_merge( $required, $optional ) as $name ) {
			$given = isset( $section[ $name ] );
			if ( ! $given && in_array( $name, $required, true ) ) {
				return null;
			}
			if ( ! $given ) {
				continue;
			}
			if ( ! is_callable( $section[ $name ] ) ) {
				return null;
			}
			$callbacks[ $name ] = $section[ $name ];
		}
		return $callbacks;
	}

	/**
	 * @param array $section Registration.
	 * @return string The plan pill of a locked section.
	 */
	private static function plan_label( array $section ) {
		$plan = isset( $section['plan'] ) ? trim( (string) $section['plan'] ) : '';
		return '' === $plan ? 'PRO' : $plan;
	}

	/**
	 * @param array  $section Registration.
	 * @param string $key     `add_label` or `remove_label`.
	 * @return string The label, or the section label when the host gave none.
	 */
	private static function label( array $section, $key ) {
		$label = isset( $section[ $key ] ) ? trim( (string) $section[ $key ] ) : '';
		return '' === $label ? $section['label'] : $label;
	}

	/**
	 * @param array  $section       Registration.
	 * @param string $section_label The section's heading.
	 * @return string The search field's name, or "Search {heading}" when the host gave none.
	 */
	private static function search_label( array $section, $section_label ) {
		$label = isset( $section['search_label'] ) ? trim( (string) $section['search_label'] ) : '';
		if ( '' !== $label ) {
			return $label;
		}
		/* translators: %s: section heading, e.g. "Shelves". */
		return sprintf( __( 'Search %s', 'modula-best-grid-gallery' ), $section_label );
	}
}
