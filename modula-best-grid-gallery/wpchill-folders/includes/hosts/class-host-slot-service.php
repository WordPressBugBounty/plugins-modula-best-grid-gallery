<?php
/**
 * Runs the host callbacks registered in the host slots and projects what
 * they return into the shapes the client reads. A callback's WP_Error is
 * returned as it is; anything else that is not the expected shape becomes
 * an error, never an empty success.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Hosts;

use WPChill\Folders\Rest\Folder_Scopes;
use WPChill\Folders\Scopes\Folder_Scope;

defined( 'ABSPATH' ) || exit;

/**
 * Class Host_Slot_Service
 */
final class Host_Slot_Service {

	// A host row view in the grid: `host:{section}:{row}`.
	const VIEW_PREFIX = 'host:';

	const ROW_ID_PATTERN = '/^[A-Za-z0-9_\-]{1,64}$/';

	// Objects one add, remove or thumbnail note request may name.
	const MAX_OBJECTS = 200;

	// Rows nest; rows deeper than this are dropped.
	const MAX_ROW_DEPTH = 8;

	// Characters of search text a host receives.
	const MAX_SEARCH_LENGTH = 100;

	// Characters of a row's refusal reason the client receives: one short sentence.
	const MAX_REFUSAL_LENGTH = 200;

	// A host's Undo token: 1–200 letters, digits, `.`, `_`, `:` or `-` (a UUID, a signed id).
	const UNDO_TOKEN_PATTERN = '/\A[A-Za-z0-9._:\-]{1,200}\z/';

	const TONES = array( 'outline', 'subtle', 'solid', 'strong' );

	const OPERATIONS = array( 'add', 'remove' );

	/**
	 * @var Host_Slot_Registry
	 */
	private $registry;

	/**
	 * Folder scope whose sections this service runs.
	 *
	 * @var string
	 */
	private $scope;

	/**
	 * @param Host_Slot_Registry $registry Registrations.
	 * @param string             $scope    Folder scope id; default the media scope (the Media Library's sections).
	 */
	public function __construct( Host_Slot_Registry $registry, $scope = Folder_Scope::MEDIA ) {
		$this->registry = $registry;
		$this->scope    = Folder_Scopes::scope_id( $scope );
	}

	/**
	 * The section's default list, or what its host finds for a search.
	 *
	 * @param string $section_id Section id.
	 * @param mixed  $user       Current user.
	 * @param mixed  $search     Raw search text; empty (or blank) for the default list.
	 * @return array|\WP_Error `{ rows, total? }`: each row `{ id, label, count, accepts, refusal?, mark?, children? }`; a search's rows
	 *                         also carry `match`. `total` (the default list of a section with a `total` callback) is how
	 *                         many rows the section holds, of which `rows` is a bounded part.
	 */
	public function rows( $section_id, $user, $search = '' ) {
		$section = $this->working_section( $section_id );
		if ( is_wp_error( $section ) ) {
			return $section;
		}

		$search = self::search_text( $search );
		if ( '' === $search ) {
			$rows = self::checked( call_user_func( $section['callbacks']['rows'], $user ) );
			if ( is_wp_error( $rows ) ) {
				return $rows;
			}
			$answer = array( 'rows' => self::project_rows( $rows, 1, false ) );
			if ( isset( $section['callbacks']['total'] ) ) {
				$total = call_user_func( $section['callbacks']['total'], $user );
				if ( ! is_int( $total ) ) {
					return is_wp_error( $total ) ? $total : self::invalid_result();
				}
				$answer['total'] = max( 0, $total );
			}
			return $answer;
		}

		if ( ! isset( $section['callbacks']['search'] ) ) {
			return self::error( 'wpchill_folders_host_search_unavailable', __( 'This section cannot be searched.', 'modula-best-grid-gallery' ), 400 );
		}
		$rows = self::checked( call_user_func( $section['callbacks']['search'], $search, $user ) );
		return is_wp_error( $rows ) ? $rows : array( 'rows' => self::project_rows( $rows, 1, true ) );
	}

	/**
	 * @param mixed $raw Raw search text.
	 * @return string Trimmed text, at most MAX_SEARCH_LENGTH characters; '' for none.
	 */
	private static function search_text( $raw ) {
		if ( ! is_string( $raw ) ) {
			return '';
		}
		return trim( mb_substr( trim( $raw ), 0, self::MAX_SEARCH_LENGTH ) );
	}

	/**
	 * @param string $section_id Section id.
	 * @param string $row_id     Row id.
	 * @param mixed  $user       Current user.
	 * @return array|\WP_Error `{ kind, tone, title, note, link, objectIds, cards, countLabel, removable }`.
	 */
	public function row( $section_id, $row_id, $user ) {
		// Outside the media scope a section has no `row`: its host lists a chosen row itself.
		$callback = $this->operation_callback( 'row', $section_id );
		if ( is_wp_error( $callback ) ) {
			return $callback;
		}

		$row = call_user_func( $callback, (string) $row_id, $user );
		if ( null === $row ) {
			return self::error( 'wpchill_folders_host_row_not_found', __( 'That row no longer exists.', 'modula-best-grid-gallery' ), 404 );
		}
		$row = self::checked( $row );
		if ( is_wp_error( $row ) ) {
			return $row;
		}

		return self::project_row( $row );
	}

	/**
	 * Add objects to a row, or remove them from it. The host does the work.
	 *
	 * @param string $operation  `add` or `remove`.
	 * @param string $section_id Section id.
	 * @param string $row_id     Row id.
	 * @param mixed  $object_ids Raw object ids.
	 * @param mixed  $user       Current user.
	 * @return array|\WP_Error `{ message, undo }`; `undo` is the host's token, or null when Undo is not possible.
	 */
	public function operate( $operation, $section_id, $row_id, $object_ids, $user ) {
		$callback = $this->operation_callback( $operation, $section_id );
		if ( is_wp_error( $callback ) ) {
			return $callback;
		}
		$ids = self::object_ids( $object_ids );
		if ( is_wp_error( $ids ) ) {
			return $ids;
		}

		return self::project_result( call_user_func( $callback, (string) $row_id, $ids, $user ) );
	}

	/**
	 * @param string $section_id Section id.
	 * @param string $row_id     Row id.
	 * @param mixed  $token      The `undo` token an add or remove returned, as the browser sent it back.
	 * @param mixed  $user       Current user.
	 * @return array|\WP_Error `{ message, undo }`.
	 */
	public function undo( $section_id, $row_id, $token, $user ) {
		$callback = $this->operation_callback( 'undo', $section_id );
		if ( is_wp_error( $callback ) ) {
			return $callback;
		}
		if ( ! self::is_undo_token( $token ) ) {
			return self::error( 'wpchill_folders_host_invalid_token', __( 'Nothing to undo.', 'modula-best-grid-gallery' ), 400 );
		}

		return self::project_result( call_user_func( $callback, (string) $row_id, $token, $user ) );
	}

	/**
	 * Whether a value has the shape of a host Undo token. A token travels to
	 * the browser and back, so the same rule decides what a host may hand out
	 * and what the undo route takes.
	 *
	 * @param mixed $token Token.
	 * @return bool
	 */
	public static function is_undo_token( $token ) {
		return is_string( $token ) && 1 === preg_match( self::UNDO_TOKEN_PATTERN, $token );
	}

	/**
	 * Every thumbnail note for the objects on screen, in one call per host.
	 *
	 * @param mixed $object_ids Raw object ids.
	 * @param mixed $user       Current user.
	 * @return array|\WP_Error `{ notes: [ { objectId, text } ] }`, several hosts' texts joined.
	 */
	public function thumbnail_notes( $object_ids, $user ) {
		$ids = self::object_ids( $object_ids );
		if ( is_wp_error( $ids ) ) {
			return $ids;
		}

		$texts = array_fill_keys( $ids, array() );
		foreach ( $this->registry->notes( Host_Slot_Registry::NOTE_THUMBNAIL ) as $callback ) {
			$notes = self::checked( call_user_func( $callback, $ids, $user ) );
			if ( is_wp_error( $notes ) ) {
				return $notes;
			}
			$texts = self::with_note_texts( $texts, $notes );
		}

		$out = array();
		foreach ( $texts as $object_id => $parts ) {
			if ( array() !== $parts ) {
				$out[] = array(
					'objectId' => $object_id,
					'text'     => implode( ' · ', $parts ),
				);
			}
		}
		return array( 'notes' => $out );
	}

	/**
	 * @param array<int, string[]> $texts Note texts so far, by asked object id.
	 * @param array                $notes One host's `[ object_id => text ]`.
	 * @return array<int, string[]> The texts with this host's non-empty ones on asked objects added.
	 */
	private static function with_note_texts( array $texts, array $notes ) {
		foreach ( $notes as $object_id => $text ) {
			$text    = is_string( $text ) ? trim( $text ) : '';
			$is_kept = '' !== $text && isset( $texts[ (int) $object_id ] );
			if ( $is_kept ) {
				$texts[ (int) $object_id ][] = $text;
			}
		}
		return $texts;
	}

	/**
	 * The header note of a media folder: the first host that has one.
	 *
	 * @param int   $folder_id Media folder id.
	 * @param mixed $user      Current user.
	 * @return array|\WP_Error `{ note: { text, action: { label, url, open }|null }|null }`.
	 */
	public function header_note( $folder_id, $user ) {
		$folder_id = (int) $folder_id;
		if ( $folder_id <= 0 ) {
			return self::error( 'wpchill_folders_host_invalid_folder', __( 'Choose a media folder.', 'modula-best-grid-gallery' ), 400 );
		}

		foreach ( $this->registry->notes( Host_Slot_Registry::NOTE_HEADER ) as $callback ) {
			$note = call_user_func( $callback, $folder_id, $user );
			if ( null === $note ) {
				continue;
			}
			$note = self::checked( $note );
			if ( is_wp_error( $note ) ) {
				return $note;
			}
			$text = isset( $note['text'] ) ? trim( (string) $note['text'] ) : '';
			if ( '' === $text ) {
				continue;
			}
			return array(
				'note' => array(
					'text'   => $text,
					'action' => self::project_action( isset( $note['action'] ) ? $note['action'] : null ),
				),
			);
		}
		return array( 'note' => null );
	}

	/**
	 * The objects WordPress's grid shows for a host row view, in the host's
	 * order. Empty for an unknown row, a row of cards or a failing callback.
	 *
	 * @param string $view `host:{section}:{row}`.
	 * @param mixed  $user Current user.
	 * @return int[]
	 */
	public function object_ids_for_view( $view, $user ) {
		$parsed = self::parse_view( $view );
		if ( null === $parsed ) {
			return array();
		}

		$row = $this->row( $parsed['section'], $parsed['row'], $user );
		if ( is_wp_error( $row ) || null === $row['objectIds'] ) {
			return array();
		}
		return $row['objectIds'];
	}

	/**
	 * The view that names a host row: `host:{section}:{row}`.
	 *
	 * @param string $section_id Section id.
	 * @param string $row_id     Row id.
	 * @return string The view, as parse_view() reads it.
	 */
	public static function view( $section_id, $row_id ) {
		return self::VIEW_PREFIX . $section_id . ':' . $row_id;
	}

	/**
	 * @param mixed $view Raw view.
	 * @return array{section: string, row: string}|null The host row it names, or null for another view.
	 */
	public static function parse_view( $view ) {
		if ( ! is_string( $view ) || 0 !== strpos( $view, self::VIEW_PREFIX ) ) {
			return null;
		}
		$parts = explode( ':', substr( $view, strlen( self::VIEW_PREFIX ) ) );
		if ( 2 !== count( $parts ) || ! preg_match( '/^[a-z0-9_\-]+$/', $parts[0] ) || ! preg_match( self::ROW_ID_PATTERN, $parts[1] ) ) {
			return null;
		}
		return array(
			'section' => $parts[0],
			'row'     => $parts[1],
		);
	}

	/**
	 * @param string $section_id Section id.
	 * @return array|\WP_Error The registered section, unless it is unknown or locked.
	 */
	private function working_section( $section_id ) {
		$section = $this->registry->section( $section_id, $this->scope );
		if ( null === $section ) {
			return self::error( 'wpchill_folders_host_section_not_found', __( 'That section is not available.', 'modula-best-grid-gallery' ), 404 );
		}
		if ( $section['locked'] ) {
			return self::error( 'wpchill_folders_host_section_locked', __( 'That section comes with the paid version.', 'modula-best-grid-gallery' ), 403 );
		}
		return $section;
	}

	/**
	 * @param string $operation  `row`, `add`, `remove` or `undo`.
	 * @param string $section_id Section id.
	 * @return callable|\WP_Error The section's callback for it; an error when the section is unknown, locked or has none.
	 */
	private function operation_callback( $operation, $section_id ) {
		$section = $this->working_section( $section_id );
		if ( is_wp_error( $section ) ) {
			return $section;
		}
		if ( ! isset( $section['callbacks'][ $operation ] ) ) {
			return self::error( 'wpchill_folders_host_operation_unavailable', __( 'That section does not take this change.', 'modula-best-grid-gallery' ), 400 );
		}
		return $section['callbacks'][ $operation ];
	}

	/**
	 * @param mixed $raw Raw object ids.
	 * @return int[]|\WP_Error Positive ids, once each, in order; an error when none or too many.
	 */
	private static function object_ids( $raw ) {
		$ids = self::positive_ids( is_array( $raw ) ? $raw : array() );
		if ( array() === $ids || count( $ids ) > self::MAX_OBJECTS ) {
			return self::error(
				'wpchill_folders_host_invalid_objects',
				/* translators: %d: maximum number of files. */
				sprintf( __( 'Choose between 1 and %d files.', 'modula-best-grid-gallery' ), self::MAX_OBJECTS ),
				400
			);
		}
		return $ids;
	}

	/**
	 * @param array $raw Raw ids.
	 * @return int[] Positive integer ids, once each, in order.
	 */
	private static function positive_ids( array $raw ) {
		$ids = array();
		foreach ( $raw as $value ) {
			$is_integer = is_int( $value ) || ( is_string( $value ) && ctype_digit( $value ) );
			if ( $is_integer && (int) $value > 0 ) {
				$ids[] = (int) $value;
			}
		}
		return array_values( array_unique( $ids ) );
	}

	/**
	 * @param mixed $result Callback result.
	 * @return array|\WP_Error The result when it is an array; its error; or an error for anything else.
	 */
	private static function checked( $result ) {
		if ( is_wp_error( $result ) || is_array( $result ) ) {
			return $result;
		}
		return self::invalid_result();
	}

	/**
	 * @return \WP_Error A host result the library cannot read.
	 */
	private static function invalid_result() {
		return self::error( 'wpchill_folders_host_invalid_result', __( 'The host returned something unexpected.', 'modula-best-grid-gallery' ), 500 );
	}

	/**
	 * @param array $rows     Host rows.
	 * @param int   $depth    Level of these rows.
	 * @param bool  $searched Rows of a search: each also says whether it is a `match` or only the ancestor of one.
	 * @return array[] Rows the client can draw.
	 */
	private static function project_rows( array $rows, $depth, $searched ) {
		$out = array();
		foreach ( $rows as $row ) {
			$id    = is_array( $row ) && isset( $row['id'] ) ? (string) $row['id'] : '';
			$label = is_array( $row ) && isset( $row['label'] ) ? trim( (string) $row['label'] ) : '';
			if ( ! preg_match( self::ROW_ID_PATTERN, $id ) || '' === $label ) {
				continue;
			}

			$projected = array(
				'id'      => $id,
				'label'   => $label,
				// null: the host counts nothing here, and the row shows no number.
				'count'   => self::project_count( $row ),
				'accepts' => ! empty( $row['accepts'] ),
			);
			// Why a row that takes no files refuses a dropped one; shown on that drop.
			$refusal = $projected['accepts'] ? '' : self::project_refusal( isset( $row['refusal'] ) ? $row['refusal'] : null );
			if ( '' !== $refusal ) {
				$projected['refusal'] = $refusal;
			}
			// The host's own entries, dragged from its list, can be dropped here.
			if ( isset( $row['takes_entries'] ) && true === $row['takes_entries'] ) {
				$projected['takes_entries'] = true;
			}
			$mark = self::project_mark( isset( $row['mark'] ) ? $row['mark'] : null );
			if ( null !== $mark ) {
				$projected['mark'] = $mark;
			}
			if ( $searched ) {
				$projected['match'] = ! isset( $row['match'] ) || false !== $row['match'];
			}
			$has_children = isset( $row['children'] ) && is_array( $row['children'] ) && $depth < self::MAX_ROW_DEPTH;
			$children     = $has_children ? self::project_rows( $row['children'], $depth + 1, $searched ) : array();
			if ( array() !== $children ) {
				$projected['children'] = $children;
			}
			$out[] = $projected;
		}
		return $out;
	}

	/**
	 * A row's refusal reason as plain text: tags stripped, whitespace folded
	 * to single spaces, at most MAX_REFUSAL_LENGTH characters.
	 *
	 * @param mixed $refusal Host `refusal`.
	 * @return string The reason; '' for none (the client then shows its own).
	 */
	private static function project_refusal( $refusal ) {
		if ( ! is_string( $refusal ) ) {
			return '';
		}
		$text = trim( (string) preg_replace( '/\s+/u', ' ', wp_strip_all_tags( $refusal ) ) );
		return trim( mb_substr( $text, 0, self::MAX_REFUSAL_LENGTH ) );
	}

	/**
	 * @param mixed $mark Host mark.
	 * @return array{label: string, icon: string}|null
	 */
	private static function project_mark( $mark ) {
		$label = is_array( $mark ) && isset( $mark['label'] ) ? trim( (string) $mark['label'] ) : '';
		if ( '' === $label ) {
			return null;
		}
		return array(
			'label' => $label,
			'icon'  => isset( $mark['icon'] ) ? sanitize_key( (string) $mark['icon'] ) : '',
		);
	}

	/**
	 * @param array $row Host selected row.
	 * @return array|\WP_Error What the header and the grid (or cards) show.
	 */
	private static function project_row( array $row ) {
		$kind  = isset( $row['kind'] ) ? trim( (string) $row['kind'] ) : '';
		$title = isset( $row['title'] ) ? trim( (string) $row['title'] ) : '';
		if ( '' === $kind || '' === $title ) {
			return self::invalid_result();
		}

		$has_cards = isset( $row['cards'] ) && is_array( $row['cards'] );
		$tone      = isset( $row['tone'] ) ? (string) $row['tone'] : '';

		return array(
			'kind'       => $kind,
			'tone'       => in_array( $tone, self::TONES, true ) ? $tone : 'solid',
			'title'      => $title,
			'note'       => isset( $row['note'] ) ? trim( (string) $row['note'] ) : '',
			'link'       => self::project_link( isset( $row['link'] ) ? $row['link'] : null ),
			'objectIds'  => $has_cards ? null : self::positive_ids( isset( $row['object_ids'] ) && is_array( $row['object_ids'] ) ? $row['object_ids'] : array() ),
			'cards'      => $has_cards ? self::project_cards( $row['cards'] ) : null,
			'countLabel' => $has_cards ? self::project_count_label( isset( $row['count_label'] ) ? $row['count_label'] : null ) : null,
			'removable'  => ! $has_cards && ! empty( $row['removable'] ),
		);
	}

	/**
	 * @param array $row Host row.
	 * @return int|null The row's count, 0 when missing; null when the host says the row has none.
	 */
	private static function project_count( array $row ) {
		if ( array_key_exists( 'count', $row ) && null === $row['count'] ) {
			return null;
		}
		return isset( $row['count'] ) ? max( 0, (int) $row['count'] ) : 0;
	}

	/**
	 * What a row's cards are, for the header's count ("2 cabinets"). Both
	 * forms or none: without them the library counts "items". Files are
	 * always counted as files, so only a row of cards takes a label.
	 *
	 * @param mixed $label Host `count_label`: `array( 'singular' => …, 'plural' => … )`.
	 * @return array{singular: string, plural: string}|null
	 */
	private static function project_count_label( $label ) {
		$singular = is_array( $label ) && isset( $label['singular'] ) ? trim( (string) $label['singular'] ) : '';
		$plural   = is_array( $label ) && isset( $label['plural'] ) ? trim( (string) $label['plural'] ) : '';
		if ( '' === $singular || '' === $plural ) {
			return null;
		}
		return array(
			'singular' => $singular,
			'plural'   => $plural,
		);
	}

	/**
	 * @param mixed $link Host link.
	 * @return array{label: string, url: string}|null
	 */
	private static function project_link( $link ) {
		$label = is_array( $link ) && isset( $link['label'] ) ? trim( (string) $link['label'] ) : '';
		$url   = is_array( $link ) && isset( $link['url'] ) ? self::url( $link['url'] ) : '';
		if ( '' === $label || '' === $url ) {
			return null;
		}
		return array(
			'label' => $label,
			'url'   => $url,
		);
	}

	/**
	 * @param array $cards Host cards.
	 * @return array[] `{ id, title, meta, image, url, open }`; a card without a title is dropped.
	 */
	private static function project_cards( array $cards ) {
		$out = array();
		foreach ( $cards as $card ) {
			$title = is_array( $card ) && isset( $card['title'] ) ? trim( (string) $card['title'] ) : '';
			if ( '' === $title ) {
				continue;
			}
			$out[] = array(
				'id'    => isset( $card['id'] ) ? (string) $card['id'] : '',
				'title' => $title,
				'meta'  => isset( $card['meta'] ) ? trim( (string) $card['meta'] ) : '',
				'image' => isset( $card['image'] ) ? self::url( $card['image'] ) : '',
				'url'   => isset( $card['url'] ) ? self::url( $card['url'] ) : '',
				'open'  => self::project_open( isset( $card['open'] ) ? $card['open'] : null ),
			);
		}
		return $out;
	}

	/**
	 * @param mixed $action Host action.
	 * @return array{label: string, url: string, open: array|null}|null An action with an address or a row to open.
	 */
	private static function project_action( $action ) {
		$label = is_array( $action ) && isset( $action['label'] ) ? trim( (string) $action['label'] ) : '';
		if ( '' === $label ) {
			return null;
		}
		$url  = isset( $action['url'] ) ? self::url( $action['url'] ) : '';
		$open = self::project_open( isset( $action['open'] ) ? $action['open'] : null );
		if ( '' === $url && null === $open ) {
			return null;
		}
		return array(
			'label' => $label,
			'url'   => $url,
			'open'  => $open,
		);
	}

	/**
	 * A host address for `href` or `src`: WordPress's allowed protocols only,
	 * so a `javascript:` address becomes '' and is not offered.
	 *
	 * @param mixed $url Host address.
	 * @return string
	 */
	public static function url( $url ) {
		return esc_url_raw( trim( (string) $url ) );
	}

	/**
	 * @param mixed $open `{ section, row }`: a host row to choose in the sidebar.
	 * @return array{section: string, row: string}|null
	 */
	private static function project_open( $open ) {
		if ( ! is_array( $open ) || ! isset( $open['section'], $open['row'] ) ) {
			return null;
		}
		return self::parse_view( self::VIEW_PREFIX . sanitize_key( (string) $open['section'] ) . ':' . (string) $open['row'] );
	}

	/**
	 * @param mixed $result Add, remove or undo result.
	 * @return array|\WP_Error `{ message, undo }`; a token of another shape offers no Undo.
	 */
	private static function project_result( $result ) {
		$result = self::checked( $result );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$token = isset( $result['undo'] ) ? $result['undo'] : null;
		return array(
			'message' => isset( $result['message'] ) ? trim( (string) $result['message'] ) : '',
			'undo'    => self::is_undo_token( $token ) ? $token : null,
		);
	}

	/**
	 * @param string $code    Error code.
	 * @param string $message Message.
	 * @param int    $status  HTTP status.
	 * @return \WP_Error
	 */
	private static function error( $code, $message, $status ) {
		return new \WP_Error( $code, $message, array( 'status' => $status ) );
	}
}
