<?php
/**
 * The stored shape of a provider map and the rule for its origin.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Provider_Map
 *
 * A map is connection_id, bucket, key, provider, origin and, when there are
 * some, files (local basename => uploaded basename, ticket 08) and objects
 * (every key the plugin put in the bucket for the attachment, ticket 10).
 *
 * Origin (decision B): uploaded when the plugin put the bytes there (offload,
 * assign into a storage folder, direct upload); adopted when ingest found the
 * object already in the bucket. A map written before origin was recorded
 * counts as adopted everywhere; nothing guesses "uploaded" from a key or from
 * metadata, because the plugin must never delete on its own an object it did
 * not upload.
 */
final class Provider_Map {

	const ORIGIN_UPLOADED = 'uploaded';

	const ORIGIN_ADOPTED = 'adopted';

	/**
	 * Post status of an attachment whose ingest has not finished (Ingest_Service): its map is not listed.
	 */
	const UNFINISHED_INGEST_STATUS = 'auto-draft';

	/**
	 * The fields a repository stores for a map.
	 *
	 * @param array      $map      Incoming map (connection_id, bucket, key, provider, origin, files, objects).
	 * @param array|null $existing The attachment's current map, null when it has none.
	 * @return array
	 */
	public static function stored( array $map, ?array $existing ) {
		$stored = array(
			'connection_id' => isset( $map['connection_id'] ) ? (string) $map['connection_id'] : '',
			'bucket'        => isset( $map['bucket'] ) ? (string) $map['bucket'] : '',
			'key'           => isset( $map['key'] ) ? (string) $map['key'] : '',
			'provider'      => isset( $map['provider'] ) ? (string) $map['provider'] : 's3',
		);

		$same_object = null !== $existing
			&& $existing['connection_id'] === $stored['connection_id']
			&& $existing['key'] === $stored['key'];
		$objects     = self::objects( $map );
		if ( $same_object ) {
			$objects = array_values( array_unique( array_merge( self::objects( $existing ), $objects ) ) );
		}

		$stored['origin'] = self::origin_for( $map, $same_object ? $existing : null );
		$stored          += self::files_field( $map );
		if ( array() !== $objects ) {
			$stored['objects'] = $objects;
		}
		return $stored;
	}

	/**
	 * A stored map as repositories return it: origin is always set (adopted when not recorded).
	 *
	 * @param int   $attachment_id Attachment id.
	 * @param array $meta          Stored map.
	 * @return array Map with attachment_id; origin_unrecorded only for a map written before origin.
	 */
	public static function read( $attachment_id, array $meta ) {
		$map = array(
			'attachment_id' => (int) $attachment_id,
			'connection_id' => (string) $meta['connection_id'],
			'bucket'        => isset( $meta['bucket'] ) ? (string) $meta['bucket'] : '',
			'key'           => (string) $meta['key'],
			'provider'      => isset( $meta['provider'] ) ? (string) $meta['provider'] : 's3',
			'origin'        => self::origin( $meta ),
		) + self::files_field( $meta );

		$objects = self::objects( $meta );
		if ( array() !== $objects ) {
			$map['objects'] = $objects;
		}
		if ( ! self::has_recorded_origin( $meta ) ) {
			$map['origin_unrecorded'] = true;
		}
		return $map;
	}

	/**
	 * @param array|null $map Map.
	 * @return string uploaded or adopted; adopted when the map has no recorded origin.
	 */
	public static function origin( $map ) {
		return is_array( $map ) && isset( $map['origin'] ) && self::ORIGIN_UPLOADED === $map['origin']
			? self::ORIGIN_UPLOADED
			: self::ORIGIN_ADOPTED;
	}

	/**
	 * @param array|null $map Map.
	 * @return bool Whether the plugin uploaded the map's objects.
	 */
	public static function is_uploaded( $map ) {
		return self::ORIGIN_UPLOADED === self::origin( $map );
	}

	/**
	 * @param array $map Stored map.
	 * @return bool
	 */
	public static function has_recorded_origin( array $map ) {
		return isset( $map['origin'] ) && in_array( $map['origin'], array( self::ORIGIN_UPLOADED, self::ORIGIN_ADOPTED ), true );
	}

	/**
	 * @param array|null $map Map.
	 * @return string[] Keys the plugin recorded as put for the attachment.
	 */
	public static function objects( $map ) {
		if ( ! is_array( $map ) || empty( $map['objects'] ) || ! is_array( $map['objects'] ) ) {
			return array();
		}
		return array_values( array_unique( array_filter( array_map( 'strval', $map['objects'] ), 'strlen' ) ) );
	}

	/**
	 * Origin of a write. A save over the same object never upgrades it: once
	 * adopted (or unknown), it stays adopted.
	 *
	 * @param array      $map      Incoming map.
	 * @param array|null $existing The current map of the same object, null for a new object.
	 * @return string
	 */
	private static function origin_for( array $map, ?array $existing ) {
		$incoming = self::origin( $map );
		if ( null === $existing ) {
			return $incoming;
		}
		return self::is_uploaded( $existing ) ? $incoming : self::ORIGIN_ADOPTED;
	}

	/**
	 * The `files` field of a map row, as stored: present only when the row renames files (Destination_Key).
	 *
	 * @param array $map Map row (or the fields given to save it).
	 * @return array{files?:array<string,string>}
	 */
	private static function files_field( array $map ) {
		if ( empty( $map['files'] ) || ! is_array( $map['files'] ) ) {
			return array();
		}
		return array( 'files' => array_map( 'strval', $map['files'] ) );
	}
}
