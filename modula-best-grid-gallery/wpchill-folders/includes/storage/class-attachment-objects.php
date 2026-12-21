<?php
/**
 * Every bucket object an attachment's map stands for.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Attachment_Objects
 */
final class Attachment_Objects {

	/**
	 * The original key, every key the map records as put (sizes no longer
	 * listed in the metadata included), and the unscaled original and sizes
	 * the metadata lists, under their uploaded names (the map's files).
	 *
	 * The bucket is never listed by prefix: another attachment's family can
	 * share a stem (a-1-150x150.jpg starts like a.jpg's sizes).
	 *
	 * @param int   $attachment_id Attachment id.
	 * @param array $map           Its provider map.
	 * @return string[] Keys, the original first.
	 */
	public static function keys( $attachment_id, array $map ) {
		$original = (string) $map['key'];
		$keys     = array_merge( array( $original ), Provider_Map::objects( $map ) );

		$meta    = function_exists( 'wp_get_attachment_metadata' ) ? wp_get_attachment_metadata( (int) $attachment_id ) : false;
		$renamed = isset( $map['files'] ) && is_array( $map['files'] ) ? $map['files'] : array();
		foreach ( self::listed_files( $meta ) as $file ) {
			$keys[] = self::sibling_key( $original, isset( $renamed[ $file ] ) ? $renamed[ $file ] : $file );
		}
		return array_values( array_unique( array_filter( $keys, 'strlen' ) ) );
	}

	/**
	 * keys(), less any key another existing attachment's map names (left alone at deletion)
	 * and any key that is not safe to send a DELETE for.
	 *
	 * @param int                     $attachment_id Attachment id.
	 * @param array                   $map           Its provider map.
	 * @param Provider_Map_Repository $maps          Provider maps.
	 * @return string[]
	 */
	public static function own_keys( $attachment_id, array $map, Provider_Map_Repository $maps ) {
		return self::deletable( self::keys( $attachment_id, $map ), $map['connection_id'], $attachment_id, $maps );
	}

	/**
	 * What bringing the attachment back to the site deletes from the bucket (decision B): its own keys
	 * when the plugin uploaded them, nothing for adopted objects or a map with no recorded origin.
	 *
	 * @param int                     $attachment_id Attachment id.
	 * @param array                   $map           Its provider map.
	 * @param Provider_Map_Repository $maps          Provider maps.
	 * @return string[]
	 */
	public static function removed_by_onload( $attachment_id, array $map, Provider_Map_Repository $maps ) {
		return Provider_Map::is_uploaded( $map ) ? self::own_keys( $attachment_id, $map, $maps ) : array();
	}

	/**
	 * The keys that are safe to delete and that no other existing attachment's map names.
	 *
	 * @param string[]                $keys          Keys.
	 * @param string                  $connection_id Connection id.
	 * @param int                     $attachment_id The attachment being deleted.
	 * @param Provider_Map_Repository $maps          Provider maps.
	 * @return string[]
	 */
	public static function deletable( array $keys, $connection_id, $attachment_id, Provider_Map_Repository $maps ) {
		$own = array();
		foreach ( $keys as $key ) {
			if ( self::is_safe_key( $key ) && ! self::is_claimed_by_other( $maps, $connection_id, $key, (int) $attachment_id ) ) {
				$own[] = $key;
			}
		}
		return $own;
	}

	/**
	 * @param Provider_Map_Repository $maps          Provider maps.
	 * @param string                  $connection_id Connection id.
	 * @param string                  $key           Key.
	 * @param int                     $attachment_id The attachment being deleted.
	 * @return bool Whether another attachment that exists is mapped to the key.
	 */
	public static function is_claimed_by_other( Provider_Map_Repository $maps, $connection_id, $key, $attachment_id ) {
		return self::is_other_existing( (int) $maps->find_attachment_id( $connection_id, $key ), $attachment_id );
	}

	/**
	 * @param int $owner         Attachment the index names (0 or less for none).
	 * @param int $attachment_id The attachment whose objects are being deleted.
	 * @return bool Whether the owner is another attachment that exists.
	 */
	private static function is_other_existing( $owner, $attachment_id ) {
		return $owner > 0 && $owner !== (int) $attachment_id && ( ! function_exists( 'get_post' ) || get_post( $owner ) );
	}

	/**
	 * The keys a later map names at the original key of a pending deletion: another existing
	 * attachment mapped there now (a later file of the same name) names its sizes too, and the index
	 * holds originals only (ticket 29). Read once per run of the record.
	 *
	 * The record's own attachment does not count, as in is_claimed_by_other(): a delete from bucket
	 * finishes its record before it drops the map. Destination_Key keeps it from taking its own
	 * recorded keys again.
	 *
	 * @param Provider_Map_Repository $maps   Provider maps.
	 * @param array                   $record Pending_Remote_Deletion record.
	 * @return array<string, int> The later map's keys, as keys; none when no other existing attachment is mapped there.
	 */
	public static function named_by_later_map( Provider_Map_Repository $maps, array $record ) {
		$owner = (int) $maps->find_attachment_id( $record['connection_id'], $record['key'] );
		if ( ! self::is_other_existing( $owner, $record['attachment_id'] ) ) {
			return array();
		}
		$map         = $maps->find_by_attachment( $owner );
		$is_that_key = is_array( $map ) && (string) $record['connection_id'] === (string) $map['connection_id'] && (string) $record['key'] === (string) $map['key'];
		return $is_that_key ? array_flip( self::keys( $owner, $map ) ) : array();
	}

	/**
	 * Whether finishing a pending deletion leaves a key to another attachment: a later map names it
	 * (named_by_later_map()), or another existing attachment is mapped to it now.
	 *
	 * @param Provider_Map_Repository $maps   Provider maps.
	 * @param array                   $record Pending_Remote_Deletion record.
	 * @param array<string, int>      $later  named_by_later_map() of the record.
	 * @param string                  $key    Key.
	 * @return bool
	 */
	public static function is_left_to_other( Provider_Map_Repository $maps, array $record, array $later, $key ) {
		return isset( $later[ (string) $key ] ) || self::is_claimed_by_other( $maps, $record['connection_id'], $key, $record['attachment_id'] );
	}

	/**
	 * A key from metadata the plugin may send a DELETE for: relative, no traversal, no control bytes.
	 *
	 * @param string $key Key.
	 * @return bool
	 */
	public static function is_safe_key( $key ) {
		$key = (string) $key;
		return '' !== $key && '/' !== $key[0] && false === strpos( $key, '..' ) && false === strpos( $key, '\\' ) && ! preg_match( '/[\x00-\x1f]/', $key );
	}

	/**
	 * @param string $object_key Original key.
	 * @param string $file       Basename beside it.
	 * @return string
	 */
	public static function sibling_key( $object_key, $file ) {
		$dir = dirname( str_replace( '\\', '/', (string) $object_key ) );
		if ( '.' === $dir || '/' === $dir ) {
			return (string) $file;
		}
		return $dir . '/' . $file;
	}

	/**
	 * @param mixed $meta Attachment metadata.
	 * @return string[] Basenames of the unscaled original and the sizes.
	 */
	private static function listed_files( $meta ) {
		if ( ! is_array( $meta ) ) {
			return array();
		}
		$files = array();
		if ( ! empty( $meta['original_image'] ) ) {
			$files[] = basename( (string) $meta['original_image'] );
		}
		foreach ( isset( $meta['sizes'] ) && is_array( $meta['sizes'] ) ? $meta['sizes'] : array() as $size ) {
			if ( is_array( $size ) && ! empty( $size['file'] ) ) {
				$files[] = (string) $size['file'];
			}
		}
		return $files;
	}
}
