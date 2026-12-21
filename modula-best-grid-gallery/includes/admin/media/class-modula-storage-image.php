<?php
/**
 * Images whose file lives on storage (a bucket the media-folder library maps
 * the attachment to). Modula never crops or resizes them: a gallery serves
 * the closest WordPress size that is already in the bucket (offload-audit
 * decision F). Nothing here creates, uploads or downloads a file.
 *
 * @package Modula
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The thumbnail rule for images on storage, and the one way Modula asks
 * whether an attachment is on storage.
 */
class Modula_Storage_Image {

	/**
	 * Whether the attachment's file lives on storage. Asked through the
	 * library's public function; false when the library is not loaded (a
	 * build without it has no storage, decision D2 of the audit).
	 *
	 * @param int $attachment_id Attachment id.
	 * @return bool
	 */
	public static function is_on_storage( $attachment_id ) {
		if ( ! function_exists( 'wpchill_folders_attachment_on_storage' ) ) {
			return false;
		}
		return wpchill_folders_attachment_on_storage( (int) $attachment_id );
	}

	/**
	 * The image a gallery tile shows for an attachment on storage.
	 *
	 * - `full`: the full image.
	 * - A size name the attachment has in the bucket: that size.
	 * - Otherwise the box the layout asks for (a size name's registered box,
	 *   or `width`/`height`, where 0 means "any"): the smallest size in the
	 *   bucket with the original's proportions that covers the box; when none
	 *   covers it, the largest such size; when there is none, the full image.
	 *
	 * Sizes come from the attachment metadata, which lists only the sizes
	 * pushed to (or found in) the bucket, so every URL names an object that
	 * exists. URLs come from WordPress, which the library answers with the
	 * bucket's URLs.
	 *
	 * @param int          $attachment_id Attachment id.
	 * @param string|array $size          Size name, or `array( 'width' => int, 'height' => int )`.
	 * @return array{url: string, width: int, height: int}|null Null when the attachment has no URL.
	 *         Width and height are 0 when the attachment's dimensions are unknown.
	 */
	public static function thumbnail( $attachment_id, $size ) {
		$attachment_id = (int) $attachment_id;
		$full          = wp_get_attachment_image_src( $attachment_id, 'full' );
		if ( ! $full || empty( $full[0] ) ) {
			return null;
		}
		$meta  = wp_get_attachment_metadata( $attachment_id );
		$meta  = is_array( $meta ) ? $meta : array();
		$sizes = isset( $meta['sizes'] ) && is_array( $meta['sizes'] ) ? $meta['sizes'] : array();

		if ( 'full' === $size ) {
			return self::source( $full );
		}
		if ( is_string( $size ) && self::is_usable_size( $sizes[ $size ] ?? null ) ) {
			return self::size_source( $attachment_id, $size, $full );
		}

		$name = self::closest_size_name( $sizes, self::requested_box( $size ), $meta );
		return null === $name ? self::source( $full ) : self::size_source( $attachment_id, $name, $full );
	}

	/**
	 * Item data without width/height attributes when `get_image_size()` gave
	 * an image on storage with unknown dimensions (taken in from storage, its
	 * header unreadable): the browser lays the tile out from the loaded image,
	 * as for rows that never carry dimensions, instead of a 0x0 image.
	 *
	 * @param array $item_data Item data with `img_attributes`.
	 * @param array $sizes     `Modula_Image::get_image_size()` answer.
	 * @return array
	 */
	public static function without_unknown_dimensions( array $item_data, array $sizes ) {
		$unknown = ! empty( $sizes['on_storage'] )
			&& ( (int) ( $sizes['width'] ?? 0 ) <= 0 || (int) ( $sizes['height'] ?? 0 ) <= 0 );
		if ( $unknown && isset( $item_data['img_attributes'] ) && is_array( $item_data['img_attributes'] ) ) {
			unset( $item_data['img_attributes']['width'], $item_data['img_attributes']['height'] );
		}
		return $item_data;
	}

	/**
	 * The name of the size the rule picks among the attachment's sizes.
	 *
	 * @param array                          $sizes Metadata sizes.
	 * @param array{0: int, 1: int}          $box   Requested width and height; 0 means any.
	 * @param array                          $meta  Attachment metadata, for the original's proportions.
	 * @return string|null Null when no size has the original's proportions.
	 */
	private static function closest_size_name( array $sizes, array $box, array $meta ) {
		$original_width  = isset( $meta['width'] ) ? (int) $meta['width'] : 0;
		$original_height = isset( $meta['height'] ) ? (int) $meta['height'] : 0;
		$candidates      = array();
		foreach ( $sizes as $name => $data ) {
			if ( ! self::is_usable_size( $data ) ) {
				continue;
			}
			$width  = (int) $data['width'];
			$height = (int) $data['height'];
			// A hard-cropped size (the square thumbnail) shows another picture than the tile asks for.
			$keeps_proportions = $original_width <= 0 || $original_height <= 0
				|| wp_image_matches_ratio( $width, $height, $original_width, $original_height );
			if ( $keeps_proportions ) {
				$candidates[ (string) $name ] = $width * $height;
			}
		}
		if ( empty( $candidates ) ) {
			return null;
		}

		asort( $candidates );
		foreach ( array_keys( $candidates ) as $name ) {
			if ( (int) $sizes[ $name ]['width'] >= $box[0] && (int) $sizes[ $name ]['height'] >= $box[1] ) {
				return $name;
			}
		}
		$names = array_keys( $candidates );
		return end( $names );
	}

	/**
	 * The width and height the layout asks for.
	 *
	 * @param string|array $size Size name, or `array( 'width' => int, 'height' => int )`.
	 * @return array{0: int, 1: int} 0 means any.
	 */
	private static function requested_box( $size ) {
		if ( is_array( $size ) ) {
			return array( absint( $size['width'] ?? 0 ), absint( $size['height'] ?? 0 ) );
		}
		$registered = wp_get_registered_image_subsizes();
		if ( is_string( $size ) && isset( $registered[ $size ] ) ) {
			return array( absint( $registered[ $size ]['width'] ), absint( $registered[ $size ]['height'] ) );
		}
		return array( 0, 0 );
	}

	/**
	 * @param mixed $data One metadata size.
	 * @return bool Whether it names a file with known dimensions.
	 */
	private static function is_usable_size( $data ) {
		return is_array( $data ) && ! empty( $data['file'] )
			&& isset( $data['width'], $data['height'] ) && (int) $data['width'] > 0 && (int) $data['height'] > 0;
	}

	/**
	 * @param int    $attachment_id Attachment id.
	 * @param string $name          A size the attachment has.
	 * @param array  $full          Full image source, used when WordPress answers nothing for the size.
	 * @return array{url: string, width: int, height: int}
	 */
	private static function size_source( $attachment_id, $name, array $full ) {
		$source = wp_get_attachment_image_src( $attachment_id, $name );
		return $source && ! empty( $source[0] ) ? self::source( $source ) : self::source( $full );
	}

	/**
	 * @param array $source `wp_get_attachment_image_src()` answer.
	 * @return array{url: string, width: int, height: int}
	 */
	private static function source( array $source ) {
		return array(
			'url'    => (string) $source[0],
			'width'  => isset( $source[1] ) ? (int) $source[1] : 0,
			'height' => isset( $source[2] ) ? (int) $source[2] : 0,
		);
	}
}
