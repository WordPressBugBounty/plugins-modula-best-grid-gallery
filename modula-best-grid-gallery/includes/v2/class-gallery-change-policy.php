<?php
/**
 * How a gallery's items may change outside its editor (ticket 26, seam 4).
 *
 * `modula_gallery_items_change_policy( null, $gallery_id )` lets Pro's bound
 * gallery say that a gallery takes its files from elsewhere. Lite's default
 * is null, an ordinary gallery. Lite reads the answer here only, once per
 * use, and presents it: the Media Library row and header, the Content
 * page's move, the editor's server add.
 *
 * @package Modula
 */

namespace Modula\V2;

defined( 'ABSPATH' ) || exit;

/**
 * The normalised change policy of one gallery.
 */
final class Gallery_Change_Policy {

	/** Policy fields that are booleans. */
	private const BOOL_FIELDS = array( 'accepts_files', 'moves' );

	/** Policy fields that are text shown to the user. */
	private const TEXT_FIELDS = array( 'refusal', 'change_note', 'move_refusal' );

	/** What a removal of an item does: `remove` takes its row out, `hide` hides a file of the bind target. */
	private const REMOVES_AS = array( 'remove', 'hide' );

	/**
	 * The gallery's policy.
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return array{accepts_files: bool, refusal: string, change_note: string, removes_as: string, moves: bool, move_refusal: string}|null
	 *         Null for an ordinary gallery, and for an answer that is not a whole policy.
	 */
	public static function for_gallery( $gallery_id ) {
		$answer = apply_filters( 'modula_gallery_items_change_policy', null, (int) $gallery_id );
		if ( ! self::is_policy( $answer ) ) {
			return null;
		}
		$fields = array_merge( self::BOOL_FIELDS, self::TEXT_FIELDS, array( 'removes_as' ) );
		return array_intersect_key( $answer, array_flip( $fields ) );
	}

	/**
	 * Why files cannot be added to the gallery through Lite's server paths
	 * (the Media Library's add, the editor's add-images), as the response.
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return \WP_Error|null `modula_gallery_bound` (409) with the policy's refusal, or null when files may be added.
	 */
	public static function add_refusal( $gallery_id ) {
		$policy = self::for_gallery( $gallery_id );
		if ( null === $policy || $policy['accepts_files'] ) {
			return null;
		}
		$message = '' !== $policy['refusal']
			? $policy['refusal']
			: __( 'Files cannot be added to this gallery here.', 'modula-best-grid-gallery' );
		// The code predates the policy; the Media Library's script and its tests read it.
		return new \WP_Error( 'modula_gallery_bound', $message, array( 'status' => 409 ) );
	}

	/**
	 * @param mixed $answer A hook's answer.
	 * @return bool Whether it holds every field with its type.
	 */
	private static function is_policy( $answer ) {
		if ( ! is_array( $answer ) ) {
			return false;
		}
		foreach ( self::BOOL_FIELDS as $field ) {
			if ( ! isset( $answer[ $field ] ) || ! is_bool( $answer[ $field ] ) ) {
				return false;
			}
		}
		foreach ( self::TEXT_FIELDS as $field ) {
			if ( ! isset( $answer[ $field ] ) || ! is_string( $answer[ $field ] ) ) {
				return false;
			}
		}
		return isset( $answer['removes_as'] ) && in_array( $answer['removes_as'], self::REMOVES_AS, true );
	}
}
