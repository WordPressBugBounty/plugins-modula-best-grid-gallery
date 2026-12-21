<?php
/**
 * Whether a gallery carries a bind record (paid-code-to-pro 26).
 *
 * A bound gallery is Pro's. Lite reads its record to present it (the editor
 * shows a PRO pill where Pro's badge would be: `bindRecord` in the editor
 * config) and to admit the bound abilities' callers against the target it
 * names. Following the target is Pro's.
 *
 * @package Modula
 */

namespace Modula\V2;

defined( 'ABSPATH' ) || exit;

/**
 * The bind record's presence, read from the gallery's meta.
 */
final class Bind_Record {

	/** Bind target type meta (`media_folder` or `remote_prefix`). */
	const META_TARGET_TYPE = '_modula_bind_target_type';

	/** Bind target id meta. */
	const META_TARGET_ID = '_modula_bind_target_id';

	/** A bind target that is a media folder. */
	const TYPE_MEDIA_FOLDER = 'media_folder';

	/** A bind target that is a storage connection's prefix. */
	const TYPE_REMOTE_PREFIX = 'remote_prefix';

	/**
	 * Whether the gallery is a Beta gallery with a bind record.
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return bool
	 */
	public static function exists( $gallery_id ) {
		$gallery_id = absint( $gallery_id );
		if ( $gallery_id < 1 || ! Beta_Settings::is_beta_gallery( $gallery_id ) ) {
			return false;
		}
		$type = (string) get_post_meta( $gallery_id, self::META_TARGET_TYPE, true );
		$id   = (string) get_post_meta( $gallery_id, self::META_TARGET_ID, true );
		return '' !== $type && '' !== $id;
	}

	/**
	 * The gallery's bind target as the record stores it: a media folder id, or
	 * a storage connection and a prefix (`<connection id>::<prefix>`).
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return array{type:string,folder_id:int}|array{type:string,connection_id:string,prefix:string}|null
	 *         Null without a record, or for a record of another type or a malformed id.
	 */
	public static function target( $gallery_id ) {
		if ( ! self::exists( $gallery_id ) ) {
			return null;
		}
		$type = (string) get_post_meta( $gallery_id, self::META_TARGET_TYPE, true );
		$id   = (string) get_post_meta( $gallery_id, self::META_TARGET_ID, true );
		if ( self::TYPE_MEDIA_FOLDER === $type ) {
			return array(
				'type'      => $type,
				'folder_id' => (int) $id,
			);
		}
		if ( self::TYPE_REMOTE_PREFIX !== $type ) {
			return null;
		}
		$separator = strpos( $id, '::' );
		if ( false === $separator ) {
			return null;
		}
		$connection_id = substr( $id, 0, $separator );
		$prefix        = substr( $id, $separator + 2 );
		if ( '' === $connection_id || '' === $prefix ) {
			return null;
		}
		return array(
			'type'          => $type,
			'connection_id' => $connection_id,
			'prefix'        => $prefix,
		);
	}
}
