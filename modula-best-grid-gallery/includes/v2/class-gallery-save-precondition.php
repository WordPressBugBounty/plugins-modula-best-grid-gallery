<?php
/**
 * The gallery editor's Save does not overwrite a gallery that changed under
 * it (ADR 0059, amended 2026-11-19).
 *
 * The editor sends the saved-state marker of the gallery it loaded (or last
 * saved) with each write of its Save, in the `X-Modula-Saved-State` header.
 * Before the route writes anything, the gallery's current marker is compared
 * with it, under the gallery write lock the item move and the Media Library's
 * add and remove take (ticket 18), so no such writer can land between the
 * compare and the write. A different marker answers a conflict with the
 * current one and writes nothing.
 *
 * A write without the header is dispatched as before: the abilities, Quick
 * Edit, the classic editor, other callers of the same routes and an editor
 * bundle older than this check.
 *
 * @package Modula
 */

namespace Modula\V2;

use Modula\Media_Library\Gallery_Write_Lock;

defined( 'ABSPATH' ) || exit;

/**
 * Class Gallery_Save_Precondition
 */
final class Gallery_Save_Precondition {

	/** Request header carrying the marker the editor's Save is based on. */
	const HEADER = 'X-Modula-Saved-State';

	/** Error code of a refused Save; the editor offers Reload or Keep editing on it. */
	const CONFLICT_CODE = 'modula_saved_state_conflict';

	/**
	 * Routes whose writes name a gallery in their path: the v2 gallery routes
	 * (settings, items, sorting) and core REST (title and status).
	 */
	const GALLERY_ROUTE_PATTERNS = array(
		'#^/modula/v2/gallery/(\d+)(?:/|$)#',
		'#^/wp/v2/modula-gallery/(\d+)/?$#',
	);

	/**
	 * Hooks the check into REST dispatch.
	 *
	 * @return void
	 */
	public static function init() {
		// Not loaded with the Media Library integration when the folders library is absent.
		require_once MODULA_PATH . 'includes/media-library/class-gallery-write-lock.php';
		add_filter( 'rest_dispatch_request', array( __CLASS__, 'dispatch' ), 10, 4 );
	}

	/**
	 * `rest_dispatch_request`, after the route's permission check: a gallery
	 * write that carries a marker runs its handler only while the marker is
	 * current, holding the gallery's write lock from the compare through the
	 * write.
	 *
	 * @param mixed            $result  An answer an earlier filter gave, or null.
	 * @param \WP_REST_Request $request Request.
	 * @param string           $route   Matched route pattern.
	 * @param array            $handler Matched handler; its `callback` writes.
	 * @return mixed Null to dispatch as usual; else the handler's answer, `modula_saved_state_conflict` (409) or `modula_gallery_busy` (409).
	 */
	public static function dispatch( $result, $request, $route, $handler ) {
		if ( null !== $result ) {
			return $result;
		}
		$expected = $request->get_header( self::HEADER );
		if ( null === $expected || ! self::is_write( $request ) ) {
			return null;
		}
		$gallery_id = self::gallery_id( $request );
		if ( 0 === $gallery_id ) {
			return null;
		}

		return Gallery_Write_Lock::run(
			array( $gallery_id ),
			static function () use ( $gallery_id, $expected, $request, $handler ) {
				$conflict = self::conflict( $gallery_id, (string) $expected );
				if ( null !== $conflict ) {
					return $conflict;
				}
				return call_user_func( $handler['callback'], $request );
			}
		);
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return bool Whether the request may write.
	 */
	private static function is_write( $request ) {
		return ! in_array( strtoupper( (string) $request->get_method() ), array( 'GET', 'HEAD', 'OPTIONS' ), true );
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return int The gallery the route writes, or 0 when it names no gallery.
	 */
	private static function gallery_id( $request ) {
		$path = (string) $request->get_route();
		foreach ( self::GALLERY_ROUTE_PATTERNS as $pattern ) {
			if ( 1 === preg_match( $pattern, $path, $match ) ) {
				$id = (int) $match[1];
				return 'modula-gallery' === get_post_type( $id ) ? $id : 0;
			}
		}
		return 0;
	}

	/**
	 * @param int    $gallery_id Gallery post ID.
	 * @param string $expected   The marker the Save is based on.
	 * @return \WP_Error|null The conflict, carrying the current marker, or null when the marker is current.
	 */
	private static function conflict( $gallery_id, $expected ) {
		$current = Gallery_Post::saved_state_marker( $gallery_id );
		if ( null !== $current && $current === $expected ) {
			return null;
		}
		return new \WP_Error(
			self::CONFLICT_CODE,
			__( 'This gallery was changed somewhere else since you opened it.', 'modula-best-grid-gallery' ),
			array(
				'status'     => 409,
				'savedState' => $current,
			)
		);
	}
}
