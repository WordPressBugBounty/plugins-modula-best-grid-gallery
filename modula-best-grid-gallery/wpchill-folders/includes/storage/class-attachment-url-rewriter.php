<?php
/**
 * Rewrite attachment URLs for attachments whose files live on a storage connection.
 *
 * Registered whenever the library runs, with or without the storage
 * entitlement: a map outlives the host that wrote it (Pro deactivated), and
 * its local files are gone. Attachments without a map are left to core.
 *
 * Rule for a map whose connection no longer exists: the attachment has no URL.
 * Every filter answers as core does for an attachment without a file (false,
 * no srcset), never with the uploads path of the remote key. The consistency
 * scan reports the same attachment as connection_missing.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Attachment_Url_Rewriter
 */
final class Attachment_Url_Rewriter {

	/**
	 * @var Provider_Map_Repository|null
	 */
	private static $maps = null;

	/**
	 * @var Connection_Locations|null
	 */
	private static $connections = null;

	/**
	 * Connection rows keyed by id, read once per request: the filters run
	 * several times for every image on a page.
	 *
	 * @var array<string, array>|null
	 */
	private static $connection_rows = null;

	/**
	 * @param Provider_Map_Repository $maps        Maps.
	 * @param Connection_Locations    $connections Where each connection's objects are (no credentials).
	 * @return void
	 */
	public static function register( Provider_Map_Repository $maps, Connection_Locations $connections ) {
		self::$maps            = $maps;
		self::$connections     = $connections;
		self::$connection_rows = null;

		if ( ! function_exists( 'add_filter' ) ) {
			return;
		}

		add_filter( 'wp_get_attachment_url', array( __CLASS__, 'filter_attachment_url' ), 10, 2 );
		add_filter( 'image_downsize', array( __CLASS__, 'filter_image_downsize' ), 10, 3 );
		add_filter( 'wp_get_original_image_url', array( __CLASS__, 'filter_original_image_url' ), 10, 2 );
		add_filter( 'wp_calculate_image_srcset', array( __CLASS__, 'filter_image_srcset' ), 10, 5 );

		foreach ( array( 'add_option_', 'update_option_', 'delete_option_' ) as $prefix ) {
			add_action( $prefix . Option_Connection_Repository::OPTION_KEY, array( __CLASS__, 'forget_connections' ) );
		}
	}

	/**
	 * Drop the per-request connection rows after the connections option changes.
	 *
	 * @return void
	 */
	public static function forget_connections() {
		self::$connection_rows = null;
	}

	/**
	 * Public URL of a file stored next to an object, such as an image size next to its original.
	 *
	 * @param array  $connection Connection row or location.
	 * @param string $key        Object key of the original.
	 * @param string $file       Basename of the file beside it.
	 * @return string Empty when the connection cannot build one.
	 */
	public static function sibling_url( array $connection, $key, $file ) {
		$url = Object_Url::served_object_url( $connection, Attachment_Objects::sibling_key( $key, $file ) );
		return is_string( $url ) ? $url : '';
	}

	/**
	 * Served URL of one of an attachment's files on storage: its original, a pushed size or the original image.
	 *
	 * @param int    $attachment_id Attachment id.
	 * @param string $file          Basename next to the original.
	 * @return string|false|null Null when the attachment is not on storage (core builds its URLs);
	 *         false when it has no URL (its connection is missing).
	 */
	public static function stored_file_url( $attachment_id, $file ) {
		$location = self::location( (int) $attachment_id );
		return null === $location ? null : self::served_url( $location, (string) $file );
	}

	/**
	 * @param string|false $url           Current URL.
	 * @param int          $attachment_id Attachment id.
	 * @return string|false
	 */
	public static function filter_attachment_url( $url, $attachment_id ) {
		$location = self::location( (int) $attachment_id );
		if ( null === $location ) {
			return $url;
		}
		return self::served_url( $location, self::key_basename( $location['key'] ) );
	}

	/**
	 * @param bool|array   $downsize      Current downsize (false to let core continue).
	 * @param int          $attachment_id Attachment id.
	 * @param string|int[] $size          Size name or [width, height].
	 * @return bool|array
	 */
	public static function filter_image_downsize( $downsize, $attachment_id, $size ) {
		if ( false !== $downsize ) {
			return $downsize;
		}

		$location = self::location( (int) $attachment_id );
		if ( null === $location ) {
			return $downsize;
		}

		$file = self::key_basename( $location['key'] );
		$url  = self::served_url( $location, $file );
		if ( false === $url ) {
			// Core continues, finds no attachment URL and returns false.
			return $downsize;
		}

		$width           = 0;
		$height          = 0;
		$is_intermediate = false;
		$meta            = function_exists( 'get_post_meta' )
			? get_post_meta( (int) $attachment_id, '_wp_attachment_metadata', true )
			: array();

		if ( is_array( $meta ) ) {
			$width  = isset( $meta['width'] ) ? (int) $meta['width'] : 0;
			$height = isset( $meta['height'] ) ? (int) $meta['height'] : 0;
			if ( is_string( $size ) && 'full' !== $size && isset( $meta['sizes'][ $size ] ) && is_array( $meta['sizes'][ $size ] ) ) {
				$size_meta = $meta['sizes'][ $size ];
				$size_file = isset( $size_meta['file'] ) ? (string) $size_meta['file'] : '';
				if ( '' !== $size_file ) {
					$url             = self::served_url( $location, $size_file );
					$is_intermediate = true;
				}
				if ( isset( $size_meta['width'] ) ) {
					$width = (int) $size_meta['width'];
				}
				if ( isset( $size_meta['height'] ) ) {
					$height = (int) $size_meta['height'];
				}
			}
		}

		return array( $url, $width, $height, $is_intermediate );
	}

	/**
	 * @param string|false $url           Current original URL.
	 * @param int          $attachment_id Attachment id.
	 * @return string|false
	 */
	public static function filter_original_image_url( $url, $attachment_id ) {
		$location = self::location( (int) $attachment_id );
		if ( null === $location ) {
			return $url;
		}

		$meta = function_exists( 'get_post_meta' )
			? get_post_meta( (int) $attachment_id, '_wp_attachment_metadata', true )
			: array();
		$file = is_array( $meta ) && ! empty( $meta['original_image'] )
			? (string) $meta['original_image']
			: self::key_basename( $location['key'] );

		return self::served_url( $location, $file );
	}

	/**
	 * Core builds every srcset candidate from the uploads URL; point each at its object instead.
	 *
	 * The candidates come from the attachment metadata, which lists only the
	 * sizes the offload pushed, so each names an object in the bucket.
	 *
	 * @param array|mixed $sources       Candidates keyed by width: {url, descriptor, value}.
	 * @param int[]       $size_array    Requested width and height.
	 * @param string      $image_src     The image's src.
	 * @param array       $image_meta    Attachment metadata.
	 * @param int         $attachment_id Attachment id, 0 when unknown.
	 * @return array|mixed
	 */
	public static function filter_image_srcset( $sources, $size_array, $image_src, $image_meta, $attachment_id ) {
		if ( ! is_array( $sources ) ) {
			return $sources;
		}

		$location = self::location( (int) $attachment_id );
		if ( null === $location ) {
			return $sources;
		}

		$rewritten = array();
		foreach ( $sources as $width => $source ) {
			$file = is_array( $source ) && isset( $source['url'] ) ? self::url_basename( (string) $source['url'] ) : '';
			$url  = '' === $file ? false : self::served_url( $location, $file );
			if ( false === $url ) {
				continue;
			}
			$source['url']       = $url;
			$rewritten[ $width ] = $source;
		}
		return $rewritten;
	}

	/**
	 * Where an attachment's files live on storage.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return array{key:string,connection:array|null}|null Null when the attachment has no map
	 *         (a local attachment); connection null when the map's connection no longer exists.
	 */
	private static function location( $attachment_id ) {
		if ( null === self::$maps || null === self::$connections || $attachment_id < 1 ) {
			return null;
		}

		$map = self::$maps->find_by_attachment( $attachment_id );
		if ( null === $map ) {
			return null;
		}

		return array(
			'key'        => (string) $map['key'],
			'connection' => self::connection( (string) $map['connection_id'] ),
			'files'      => isset( $map['files'] ) && is_array( $map['files'] ) ? $map['files'] : array(),
		);
	}

	/**
	 * @param array{key:string,connection:array|null,files:array<string,string>} $location Attachment location.
	 * @param string                                                             $file     Basename next to the original,
	 *                                                                                     as the metadata names it.
	 * @return string|false False when the attachment has no URL (its connection is missing).
	 */
	private static function served_url( array $location, $file ) {
		if ( null === $location['connection'] ) {
			return false;
		}
		// A renamed family: until the metadata carries the uploaded names, the map does (Destination_Key).
		$file = isset( $location['files'][ $file ] ) ? (string) $location['files'][ $file ] : $file;
		$url  = self::sibling_url( $location['connection'], $location['key'], $file );
		return '' === $url ? false : $url;
	}

	/**
	 * @param string $id Connection id.
	 * @return array|null
	 */
	private static function connection( $id ) {
		if ( null === self::$connection_rows ) {
			self::$connection_rows = self::$connections->all();
		}
		return isset( self::$connection_rows[ $id ] ) ? self::$connection_rows[ $id ] : null;
	}

	/**
	 * @param string $key Object key.
	 * @return string
	 */
	private static function key_basename( $key ) {
		$parts = explode( '/', str_replace( '\\', '/', (string) $key ) );
		return (string) end( $parts );
	}

	/**
	 * @param string $url Absolute URL.
	 * @return string Basename of its path, '' when it has none.
	 */
	private static function url_basename( $url ) {
		// phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- Fallback only: the library's CLI tests load this class without WordPress.
		$path = function_exists( 'wp_parse_url' ) ? wp_parse_url( $url, PHP_URL_PATH ) : parse_url( $url, PHP_URL_PATH );
		if ( ! is_string( $path ) || '' === $path ) {
			return '';
		}
		return self::key_basename( $path );
	}
}
