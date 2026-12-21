<?php

/**
 * Modula Item Data Processor
 * Processes gallery item data in a predictable, sequential manner
 *
 * @package Modula
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Processes gallery item data through all transformation steps
 */
class Modula_Item_Data_Processor {

	/**
	 * Hover v2 free slots from this Y (% of the tile) can reach the collapsed
	 * share button's band. Mirrors `HOVER_SLOT_SHARE_BAND_MIN_Y` in the
	 * editor's `hoverSlotRails.js`.
	 */
	const HOVER_SHARE_BAND_MIN_Y = 60;

	/**
	 * Title and caption on neighbouring rows of the hover v2 text grid, at most
	 * this far apart (% of the tile height), share one text scrim band (unless
	 * the text sits at the bottom edge); farther apart, one scrim runs from the
	 * nearer tile edge. Mirrors
	 * `HOVER_SCRIM_JOIN_MAX_DY` in the editor's `hoverSlotRails.js`.
	 */
	const HOVER_SCRIM_JOIN_MAX_DY = 20;

	/**
	 * Title and caption farther apart scrim from the top edge while the text
	 * block's middle is at or above this Y (% of the tile), else from the
	 * bottom. Mirrors `HOVER_SCRIM_TOP_EDGE_MAX_MID_Y` in `hoverSlotRails.js`.
	 */
	const HOVER_SCRIM_TOP_EDGE_MAX_MID_Y = 50;

	/**
	 * Title or caption at or below this Y (% of the tile) puts the text at the
	 * bottom edge: one scrim from that edge, however close the two are (the
	 * simple moves' 70 / 84). Mirrors `HOVER_SCRIM_BOTTOM_EDGE_MIN_Y` in
	 * `hoverSlotRails.js`.
	 */
	const HOVER_SCRIM_BOTTOM_EDGE_MIN_Y = 84;

	/**
	 * Gallery types whose tiles are resized to the grid image size (and, on the
	 * classic modern shortcode, get a srcset). Beta-only Bento resizes like Masonry.
	 */
	const RESIZED_GALLERY_TYPES = array( 'creative-gallery', 'custom-grid', 'grid', 'justified-grid', 'parallax-masonry', 'uniform-grid', 'fit-grid', 'polaroid', 'bento' );

	/**
	 * Gallery types whose items carry the grid image size and crop flags. Not the
	 * resize list: Justified and Parallax size their tiles from the photo.
	 */
	const GRID_SETTINGS_GALLERY_TYPES = array( 'creative-gallery', 'grid', 'custom-grid', 'uniform-grid', 'fit-grid', 'polaroid', 'bento' );

	/**
	 * Process item data through all transformation steps
	 *
	 * @param array  $image      Image data
	 * @param array  $settings   Gallery settings
	 * @param string $gallery_id Gallery ID
	 * @param array  $images     All gallery images (for context)
	 * @return array Processed item data
	 */
	public function process( $image, $settings, $gallery_id, $images ) {
		// Initialize base item data structure
		$item_data = $this->initialize_item_data( $image, $settings, $gallery_id );

		// No image URL / poster — do not run downstream steps on an empty shell (filters may then
		// only partially populate item_data and break render_item_html / templates).
		if ( ! is_array( $item_data ) || empty( $item_data ) ) {
			return array();
		}

		// Apply transformations in order
		$item_data = $this->process_image_sizes( $item_data, $image, $settings );
		// Custom-grid span must exist before srcset/sizes so eager sizes can use it.
		$item_data = $this->process_custom_grid( $item_data, $image, $settings );
		if ( ! isset( $settings['modula_display_context'] ) ) {
			$item_data = $this->process_srcset_sizes( $item_data, $image, $settings, is_array( $images ) ? count( $images ) : 0 );
		}
		$item_data = $this->process_lightbox_and_links( $item_data, $image, $settings );
		$item_data = $this->process_hover_effects( $item_data, $this->hover_settings_for_item( $image, $settings ) );
		$item_data = $this->process_grid_settings( $item_data, $image, $settings );
		$item_data = $this->process_item_css_classes( $item_data, $image );

		return $item_data;
	}

	/**
	 * Gallery settings with the image's own hover effect, when it has one the
	 * site may use (`Item_Fields::hover_builder_for_item`).
	 *
	 * @param array $image    Gallery item row.
	 * @param array $settings Gallery settings.
	 * @return array Settings for this item's hover.
	 */
	private function hover_settings_for_item( $image, $settings ) {
		$builder = \Modula\V2\Images\Item_Fields::hover_builder_for_item( $image );
		if ( null === $builder ) {
			return $settings;
		}
		$settings['hover_builder'] = $builder;
		return $settings;
	}

	/**
	 * Adds the image's own CSS classes to its element.
	 *
	 * @param array $item_data Item data.
	 * @param array $image     Gallery item row.
	 * @return array Modified item data
	 */
	private function process_item_css_classes( $item_data, $image ) {
		$classes = \Modula\V2\Images\Item_Fields::item_classes( $image );
		if ( array() === $classes ) {
			return $item_data;
		}
		$item_data['item_classes'] = array_values( array_unique( array_merge( $item_data['item_classes'], $classes ) ) );
		return $item_data;
	}

	/** Beta candidates follow layout sizing hooks and precede delivery/protection hooks. */
	public static function prepare_beta_responsive_images( $item_data, $image, $settings, $images = array() ) {
		if ( ! isset( $settings['modula_display_context'] ) || empty( $item_data ) ) {
			return $item_data;
		}
		// Beta uses native lazy loading, including in its no-JavaScript fallback.
		if ( empty( $item_data['img_attributes']['src'] ) && ! empty( $item_data['img_attributes']['data-src'] ) ) {
			$item_data['img_attributes']['src'] = $item_data['img_attributes']['data-src'];
		}
		$processor = new self();
		return $processor->process_srcset_sizes( $item_data, $image, $settings, is_array( $images ) ? count( $images ) : 0 );
	}

	/**
	 * Optional data-focal-* attributes for object-position (React gallery / CSS).
	 *
	 * @param array $image Gallery row.
	 * @return array
	 */
	private function focal_img_attribute_subset( $image ) {
		if ( ! is_array( $image ) || ! isset( $image['focal_x'], $image['focal_y'] ) ) {
			return array();
		}
		if ( '' === $image['focal_x'] || '' === $image['focal_y'] ) {
			return array();
		}
		$fx = floatval( $image['focal_x'] );
		$fy = floatval( $image['focal_y'] );
		if ( ! is_finite( $fx ) || ! is_finite( $fy ) ) {
			return array();
		}
		$fx   = min( 1, max( 0, $fx ) );
		$fy   = min( 1, max( 0, $fy ) );
		$out  = array(
			'data-focal-x' => (string) $fx,
			'data-focal-y' => (string) $fy,
		);
		$crop = $this->focal_crop_img_attribute_subset( $image );
		return array_merge( $out, $crop );
	}

	/**
	 * Optional data-focal-crop-* (normalized 0–1 rect on source) for zoom + pan parity with editor.
	 *
	 * @param array $image Gallery row.
	 * @return array
	 */
	private function focal_crop_img_attribute_subset( $image ) {
		if ( ! is_array( $image ) ) {
			return array();
		}
		foreach ( array( 'focal_crop_x', 'focal_crop_y', 'focal_crop_w', 'focal_crop_h' ) as $k ) {
			if ( ! isset( $image[ $k ] ) || '' === (string) $image[ $k ] ) {
				return array();
			}
		}
		$x = floatval( $image['focal_crop_x'] );
		$y = floatval( $image['focal_crop_y'] );
		$w = floatval( $image['focal_crop_w'] );
		$h = floatval( $image['focal_crop_h'] );
		if ( ! is_finite( $x ) || ! is_finite( $y ) || ! is_finite( $w ) || ! is_finite( $h ) || $w <= 0 || $h <= 0 ) {
			return array();
		}
		$x = min( 1, max( 0, $x ) );
		$y = min( 1, max( 0, $y ) );
		$w = min( 1, max( 1e-6, $w ) );
		$h = min( 1, max( 1e-6, $h ) );
		return array(
			'data-focal-crop-x' => (string) $x,
			'data-focal-crop-y' => (string) $y,
			'data-focal-crop-w' => (string) $w,
			'data-focal-crop-h' => (string) $h,
		);
	}

	/**
	 * Initialize base item data structure
	 *
	 * @param array  $image      Image data
	 * @param array  $settings   Gallery settings
	 * @param string $gallery_id Gallery ID
	 * @return array Initial item data
	 */
	private function initialize_item_data( $image, $settings, $gallery_id ) {
		$full_img_src = $this->get_full_image_url( $image['id'], $image );
		if ( ! $full_img_src ) {
			return array();
		}

		$should_hide_title = Modula_Helper::is_truthy_flag( $settings['hide_title'] ?? false )
			|| Modula_Helper::is_truthy_flag( $image['hide_title'] ?? false );

		return array(
			'title'                  => Modula_Helper::get_title( $image, 'title' ),
			'description'            => Modula_Helper::get_description( $image, 'caption' ),
			'lightbox'               => $settings['lightbox'],
			'hide_title'             => $should_hide_title,
			'hide_description'       => Modula_Helper::is_truthy_flag( $settings['hide_description'] ?? false ),
			'hide_socials'           => ! boolval( $settings['enableSocial'] ) || boolval( $settings['socialDesktopCollapsed'] ),
			'enableTwitter'          => boolval( $settings['enableTwitter'] ),
			'enableWhatsapp'         => boolval( $settings['enableWhatsapp'] ),
			'enableFacebook'         => boolval( $settings['enableFacebook'] ),
			'enablePinterest'        => boolval( $settings['enablePinterest'] ),
			'enableLinkedin'         => boolval( $settings['enableLinkedin'] ),
			'enableEmail'            => boolval( $settings['enableEmail'] ),
			'socialDesktopCollapsed' => boolval( $settings['socialDesktopCollapsed'] ),
			'lazyLoad'               => boolval( $settings['lazy_load'] ),
			/* Full gallery settings for HTML sizes estimate (add_responsive_attributes). */
			'settings'               => $settings,
			'gallery_type'           => isset( $settings['type'] ) ? $settings['type'] : 'creative-gallery',
			'item_classes'           => array( 'modula-item' ),
			'item_attributes'        => array(),
			'link_classes'           => array( 'tile-inner', 'modula-item-link' ),
			'link_attributes'        => array(
				'data-image-id' => $image['id'],
				'role'          => 'button',
			),
			'img_classes'            => array( 'pic', 'wp-image-' . $image['id'] ),
			'img_attributes'         => array_merge(
				array(
					'data-valign' => isset( $image['valign'] ) ? esc_attr( $image['valign'] ) : 'center',
					'data-halign' => isset( $image['halign'] ) ? esc_attr( $image['halign'] ) : 'center',
					'alt'         => isset( $image['alt'] ) ? $image['alt'] : '',
					'data-full'   => $full_img_src,
					'title'       => isset( $image['title'] ) ? $image['title'] : '',
				),
				$this->focal_img_attribute_subset( $image )
			),
			'social_attributes'      => array(
				'data-modula-gallery-id' => preg_replace( '/[^0-9]/', '', $gallery_id ),
				'data-modula-item-id'    => absint( $image['id'] ),
				'data-modula-image-src'  => $full_img_src,
			),
		);
	}

	/**
	 * Get full image URL, handling HEIC/HEIF formats, Modula Video poster, and video attachments
	 *
	 * @param int   $image_id Attachment ID
	 * @param array $image    Gallery row (optional; used for video_thumbnail / video items)
	 * @return string|false Image URL or false on failure
	 */
	private function get_full_image_url( $image_id, $image = array() ) {
		if ( is_array( $image ) && isset( $image['video_template'] ) && 1 === (int) $image['video_template'] ) {
			foreach ( array( 'video_thumbnail', 'thumbnail', 'full' ) as $thumb_key ) {
				if ( empty( $image[ $thumb_key ] ) || ! is_string( $image[ $thumb_key ] ) ) {
					continue;
				}
				$thumb = trim( $image[ $thumb_key ] );
				if ( '' !== $thumb ) {
					return $thumb;
				}
			}
		}

		$image_id = absint( $image_id );
		if ( ! $image_id ) {
			return false;
		}

		$mime_type = get_post_mime_type( $image_id );

		if ( 'image/heic' === $mime_type || 'image/heif' === $mime_type ) {
			$full_img_src = wp_get_attachment_image_src( $image_id, 'full' );
			if ( ! $full_img_src || ! isset( $full_img_src[0] ) ) {
				return false;
			}
			return $full_img_src[0];
		}

		$original = wp_get_original_image_url( $image_id );
		if ( $original ) {
			return $original;
		}

		// Modula Video: row often stores poster on video_thumbnail while attachment is video/mp4.
		if ( ! empty( $image['video_thumbnail'] ) && is_string( $image['video_thumbnail'] ) ) {
			$thumb = trim( $image['video_thumbnail'] );
			if ( '' !== $thumb ) {
				return $thumb;
			}
		}

		$full = wp_get_attachment_image_src( $image_id, 'full' );
		if ( $full && ! empty( $full[0] ) ) {
			return $full[0];
		}

		$url = wp_get_attachment_url( $image_id );
		return $url ? $url : false;
	}

	/**
	 * Process image sizes and generate resized URLs
	 *
	 * @param array $item_data Item data
	 * @param array $image     Image data
	 * @param array $settings  Gallery settings
	 * @return array Modified item data
	 */
	private function process_image_sizes( $item_data, $image, $settings ) {
		// Check if image resizing is enabled
		if ( ! apply_filters( 'modula_resize_images', true, $settings, $item_data ) ) {
			return $item_data;
		}

		$gallery_type = $settings['type'] ?? 'creative-gallery';

		if ( ! in_array( $gallery_type, self::RESIZED_GALLERY_TYPES, true ) ) {
			return $item_data;
		}

		$resizer = new Modula_Image();

		// Determine grid sizes
		$grid_sizes = $this->get_grid_sizes( $settings, $image );
		$crop       = $this->should_crop_image( $settings );

		// Get image size information
		$sizes = $resizer->get_image_size( $image['id'], $gallery_type, $grid_sizes, $crop );
		if ( is_wp_error( $sizes ) || ! is_array( $sizes ) || ! isset( $sizes['url'], $sizes['width'], $sizes['height'] ) ) {
			return $item_data;
		}

		// Handle full-size images
		$original_image = false;
		if ( 'full' === $grid_sizes ) {
			// Beta tiles show the current attachment edit; original/full links stay separate.
			$original_image = isset( $settings['modula_display_context'] )
				? $sizes['url']
				: $this->get_full_image_url( $image['id'], $image );
		}

		// Resize image; an image on storage is served at an existing size, never resized.
		$resized    = empty( $sizes['on_storage'] )
			? $resizer->resize_image( $sizes['url'], $sizes['width'], $sizes['height'], $crop )
			: $sizes['thumb_url'];
		$image_info = false;

		if ( is_wp_error( $resized ) ) {
			$resized = $sizes['url'];
		}

		if ( isset( $resized['resized_url'] ) ) {
			$image_url  = $resized['resized_url'];
			$image_info = $resized['image_info'];
		} else {
			$image_url = $resized;
		}

		// Update item data with image URLs and dimensions
		$item_data['img_attributes']['width']    = $sizes['width'];
		$item_data['img_attributes']['height']   = $sizes['height'];
		$item_data['image_full']                 = $sizes['url'];
		$item_data['image_url']                  = isset( $sizes['thumb_url'] ) ? $sizes['thumb_url'] : $image_url;
		$item_data['img_attributes']['src']      = $original_image ? $original_image : ( isset( $sizes['thumb_url'] ) ? $sizes['thumb_url'] : $image_url );
		$item_data['img_attributes']['data-src'] = $original_image ? $original_image : ( isset( $sizes['thumb_url'] ) ? $sizes['thumb_url'] : $image_url );
		$item_data['image_info']                 = $image_info;

		return Modula_Storage_Image::without_unknown_dimensions( $item_data, $sizes );
	}

	/**
	 * Add srcset and sizes to img_attributes for responsive/retina (JSON frontend).
	 *
	 * @param array $item_data  Item data
	 * @param array $image      Image data
	 * @param array $settings   Gallery settings
	 * @param int   $item_count Images in the gallery; 0 when unknown.
	 * @return array Modified item data
	 */
	private function process_srcset_sizes( $item_data, $image, $settings, $item_count = 0 ) {
		$troubleshoot_opt = get_option( 'modula_troubleshooting_option', array() );
		$disable_srcset   = isset( $troubleshoot_opt['disable_srcset'] ) ? (bool) $troubleshoot_opt['disable_srcset'] : false;
		if ( true === apply_filters( 'modula_troubleshooting_disable_srcset', $disable_srcset ) ) {
			return $item_data;
		}

		$gallery_type = $settings['type'] ?? 'creative-gallery';
		// Beta's former HTML pass covered every image layout, including BnB and Slider.
		if ( ! isset( $settings['modula_display_context'] ) && ! in_array( $gallery_type, self::RESIZED_GALLERY_TYPES, true ) ) {
			return $item_data;
		}

		$attachment_id = isset( $image['id'] ) ? (int) $image['id'] : 0;
		if ( ! $attachment_id ) {
			return $item_data;
		}

		$image_meta = wp_get_attachment_metadata( $attachment_id );
		if ( empty( $image_meta ) || empty( $image_meta['sizes'] ) ) {
			return $item_data;
		}

		$full_image = isset( $item_data['image_full'] ) ? $item_data['image_full'] : '';
		if ( ! $full_image ) {
			$full_image = $this->get_full_image_url( $attachment_id, $image );
		}
		if ( ! $full_image ) {
			return $item_data;
		}

		$img_w = isset( $item_data['img_attributes']['width'] ) ? (int) $item_data['img_attributes']['width'] : 0;
		$img_h = isset( $item_data['img_attributes']['height'] ) ? (int) $item_data['img_attributes']['height'] : 0;
		if ( $img_w <= 0 || $img_h <= 0 ) {
			$img_w = isset( $image_meta['width'] ) ? (int) $image_meta['width'] : 1600;
			$img_h = isset( $image_meta['height'] ) ? (int) $image_meta['height'] : 1200;
		}
		if ( $img_w <= 0 || $img_h <= 0 ) {
			return $item_data;
		}

		// Use a generous size so srcset includes large/2x options.
		$max_edge = 1600;
		if ( $img_w >= $img_h ) {
			$size_array = array( min( $img_w, $max_edge ), (int) round( $img_h * min( $img_w, $max_edge ) / $img_w ) );
		} else {
			$size_array = array( (int) round( $img_w * min( $img_h, $max_edge ) / $img_h ), min( $img_h, $max_edge ) );
		}

		// Crop candidates are Modula crops, which an image on storage never gets.
		$srcset    = apply_filters( 'modula_template_image_srcset', array(), (object) $item_data, $image_meta );
		$beta_crop = isset( $settings['modula_display_context'] )
			&& ! empty( $image_meta['width'] ) && ! empty( $image_meta['height'] )
			&& ! wp_image_matches_ratio( $image_meta['width'], $image_meta['height'], $img_w, $img_h )
			&& ! Modula_Storage_Image::is_on_storage( $attachment_id );
		if ( $beta_crop && ! empty( $item_data['img_attributes']['src'] ) ) {
			$srcset = $this->get_beta_crop_srcset( $item_data, $image_meta, $settings, $full_image );
		} elseif ( empty( $srcset ) && function_exists( 'wp_calculate_image_srcset' ) ) {
			$srcset = wp_calculate_image_srcset( $size_array, $full_image, $image_meta, $attachment_id );
		}
		if ( $srcset && is_string( $srcset ) ) {
			$item_data['img_attributes']['srcset'] = $srcset;
			$image_src                             = isset( $item_data['img_attributes']['src'] ) ? $item_data['img_attributes']['src'] : $full_image;
			list( $image_src )                     = explode( '?', $image_src );
			$sizes                                 = modula_resolve_image_sizes_attr(
				array(
					'settings'      => $settings,
					'size_array'    => $size_array,
					'image_src'     => $image_src,
					'image_meta'    => $image_meta,
					'attachment_id' => $attachment_id,
					'lazy'          => ! empty( $item_data['lazyLoad'] ) || ! empty( $settings['lazy_load'] ) || ! empty( $settings['lazyLoad'] ),
					'item_count'    => $item_count,
					'data'          => $item_data,
				)
			);
			if ( $sizes && is_string( $sizes ) ) {
				$item_data['img_attributes']['sizes'] = $sizes;
			}
		}

		return $item_data;
	}

	/**
	 * Fill cropped main-image size gaps without mixing unrelated crop origins.
	 * Registered crops use their declared alignment; Modula crops retain their encoded alignment.
	 * Unknown/filtered crops retain their selected file because a ratio alone is unsafe.
	 *
	 * @param array  $item_data  Item data with the tile's img_attributes.
	 * @param array  $image_meta Attachment metadata.
	 * @param array  $settings   Gallery settings.
	 * @param string $full_image Full image URL that process_srcset_sizes resolved. Items whose
	 *                           resize step was skipped (Pro video, SpeedUp) have no `image_full`.
	 * @return string Comma-separated srcset.
	 */
	private function get_beta_crop_srcset( $item_data, $image_meta, $settings, $full_image ) {
		$src    = $item_data['img_attributes']['src'];
		$width  = (int) $item_data['img_attributes']['width'];
		$height = (int) $item_data['img_attributes']['height'];
		$srcset = array( $src . ' ' . $width . 'w' );
		$file   = wp_basename( wp_parse_url( $src, PHP_URL_PATH ) );
		$stem   = pathinfo( wp_basename( wp_parse_url( $full_image, PHP_URL_PATH ) ), PATHINFO_FILENAME );
		$slider = 'slider' === ( $settings['type'] ?? '' );
		$size   = $settings[ $slider ? 'slider_image_size' : 'grid_image_size' ] ?? '';
		$align  = 'c';

		if ( 'custom' === $size ) {
			$crop = $slider ? ! empty( $settings['slider_image_crop'] ) : $this->should_crop_image( $settings );
			if ( ! $crop || ! preg_match( '/^' . preg_quote( $stem, '/' ) . '-' . $width . 'x' . $height . '_([ctlrb]+)\.[^.]+$/', $file, $match ) ) {
				return implode( ', ', $srcset );
			}
			$align = $match[1];
		} else {
			$registered = wp_get_registered_image_subsizes();
			$crop       = $registered[ $size ]['crop'] ?? false;
			$selected   = $image_meta['sizes'][ $size ] ?? array();
			if ( ! $crop || $file !== ( $selected['file'] ?? '' ) ) {
				return implode( ', ', $srcset );
			}
			// Thumbnail-only edits have their own source token. Do not reconstruct that
			// independent composition from the unchanged full attachment (or stale edits).
			if ( $stem !== preg_replace( '/-\d+x\d+$/', '', pathinfo( $file, PATHINFO_FILENAME ) ) ) {
				return implode( ', ', $srcset );
			}
			$dimensions = image_resize_dimensions(
				$image_meta['width'], $image_meta['height'],
				$registered[ $size ]['width'], $registered[ $size ]['height'], $crop
			);
			if ( ! $dimensions || $width !== $dimensions[4] || $height !== $dimensions[5] ) {
				return implode( ', ', $srcset );
			}
			if ( is_array( $crop ) ) {
				$horizontal = array( 'left' => 'l', 'center' => '', 'right' => 'r' );
				$vertical   = array( 'top' => 't', 'center' => '', 'bottom' => 'b' );
				$align      = ( $vertical[ $crop[1] ] ?? '' ) . ( $horizontal[ $crop[0] ] ?? '' );
				$align      = $align ?: 'c';
			}
		}

		// Cap at the available crop pixels: never enlarge a small source. These main
		// tile steps cover the demonstrated mobile DPR-2 gap and wider desktop slots.
		$limit = min( 1600, (int) $image_meta['width'], (int) floor( $image_meta['height'] * $width / $height ) );
		$steps = array_unique( array_map(
			function ( $step ) use ( $limit ) {
				return min( $step, $limit );
			},
			array( 320, 640, 960, 1280, 1600 )
		) );
		$resizer = new Modula_Image();
		foreach ( $steps as $candidate_width ) {
			if ( $candidate_width <= $width ) {
				continue;
			}
			// These extra Beta candidates follow the site's native encoding policy.
			// Forcing quality 100 here inflates origin delivery when SpeedUp redirects.
			$resized = $resizer->resize_image(
				$full_image, $candidate_width, (int) round( $candidate_width * $height / $width ), true, $align, null
			);
			if ( ! is_wp_error( $resized ) && ! empty( $resized['resized_url'] ) ) {
				$srcset[] = $resized['resized_url'] . ' ' . $candidate_width . 'w';
			}
		}
		return implode( ', ', $srcset );
	}

	/**
	 * Get grid sizes based on settings
	 *
	 * @param array $settings Gallery settings
	 * @param array $image    Image data
	 * @return array|string Grid sizes
	 */
	private function get_grid_sizes( $settings, $image ) {
		if ( 'custom' !== $settings['grid_image_size'] ) {
			return $settings['grid_image_size'];
		}

		if ( 'custom-grid' === $settings['type'] ) {
			return array(
				'width'  => absint( $settings['img_size'] ) * absint( $image['width'] ),
				'height' => absint( $settings['img_size'] ) * absint( $image['height'] ),
			);
		}

		return array(
			'width'  => $settings['grid_image_dimensions']['width'],
			'height' => $settings['grid_image_dimensions']['height'],
		);
	}

	/**
	 * Determine if image should be cropped
	 *
	 * @param array $settings Gallery settings
	 * @return bool Whether to crop
	 */
	private function should_crop_image( $settings ) {
		if ( 'custom' !== $settings['grid_image_size'] ) {
			return false;
		}

		if ( 'custom-grid' === $settings['type'] ) {
			$settings['img_crop'] = isset( $settings['img_crop'] ) ? $settings['img_crop'] : 1;
			return boolval( $settings['img_crop'] );
		}

		return boolval( $settings['grid_image_crop'] );
	}

	/**
	 * Process lightbox and link settings
	 *
	 * @param array $item_data Item data
	 * @param array $image     Image data
	 * @param array $settings  Gallery settings
	 * @return array Modified item data
	 */
	private function process_lightbox_and_links( $item_data, $image, $settings ) {
		// Elementor compatibility
		if ( class_exists( '\Elementor\Plugin' ) ) {
			$item_data['link_attributes']['data-elementor-open-lightbox'] = 'no';
		}

		// ADA compliance - make focusable
		$item_data['link_attributes']['tabindex'] = 0;

		// Get caption (skip WP attachment APIs for video template / non-numeric ids).
		$caption = function_exists( 'modula_resolve_item_caption' )
			? modula_resolve_item_caption( $image )
			: ( isset( $image['description'] ) ? (string) $image['description'] : '' );

		$item_data['img_attributes']['data-caption'] = $caption;

		// Handle different lightbox types
		$lightbox = function_exists( 'modula_coerce_lightbox_click_mode' )
			? modula_coerce_lightbox_click_mode( $settings['lightbox'] ?? '' )
			: ( $settings['lightbox'] ?? '' );

		if ( '' === $lightbox || 'no-link' === $lightbox ) {
			return modula_apply_per_image_link_for_no_link_mode( $item_data, $image );
		}

		if ( 'external-url' === $lightbox || 'attachment-page' === $lightbox ) {
			$item_data['link_classes'][]                = 'modula-simple-link';
			$item_data['item_classes'][]                = 'modula-simple-link';
			$item_data['link_attributes']['aria-label'] = esc_html__( 'Open external link', 'modula-best-grid-gallery' );

			if ( isset( $image['link'] ) && '' !== $image['link'] ) {
				$item_data['link_attributes']['href'] = $image['link'];
				if ( isset( $image['target'] ) && '1' === $image['target'] ) {
					$item_data['link_attributes']['target'] = '_blank';
				}
			} else {
				$fallback                             = isset( $item_data['image_full'] ) ? (string) $item_data['image_full'] : '';
				$item_data['link_attributes']['href'] = function_exists( 'modula_resolve_simple_link_href' )
					? modula_resolve_simple_link_href( $image, $fallback )
					: $fallback;
			}
		} elseif (
			( 'fancybox' === $lightbox || 'lightbox-prefer-url' === $lightbox )
			&& '' !== modula_item_redirect_url( $image )
		) {
			$item_data = modula_apply_per_item_redirect_link( $item_data, $image );
		} else {
			// Standard lightbox
			if ( modula_href_required() ) {
				$item_data['link_attributes']['href'] = $item_data['image_full'];
			}
			$item_data['link_attributes']['rel']          = $settings['gallery_id'];
			$item_data['link_attributes']['data-caption'] = $caption;
			$item_data['link_attributes']['aria-label']   = esc_html__( 'Open image in lightbox', 'modula-best-grid-gallery' );
			$item_data['link_attributes']['role']         = 'button';
		}

		// Handle togglelightbox override
		if ( isset( $image['togglelightbox'] ) && 1 === $image['togglelightbox'] ) {
			$item_data['link_classes'][] = 'modula-simple-link';
			$item_data['link_classes'][] = 'modula-no-follow';
		}

		return $item_data;
	}

	/**
	 * Horizontal translate anchor for hover v2 free slots.
	 *
	 * @param int $x Slot X position (0–100).
	 * @return string
	 */
	private function hover_slot_anchor_percent( $x ) {
		$x = (int) $x;
		if ( 50 === $x ) {
			return '-50%';
		}
		return $x > 50 ? '-100%' : '0%';
	}

	/**
	 * Max slot width (% of tile) from anchor to nearest horizontal edge.
	 *
	 * @param int $x Slot X position (0–100).
	 * @return int
	 */
	private function hover_slot_max_width_percent( $x ) {
		$x = min( 100, max( 0, (int) $x ) );
		if ( 50 === $x ) {
			return 100;
		}
		$span = $x > 50 ? $x : ( 100 - $x );
		return max( 15, $span );
	}

	/**
	 * Text alignment for hover v2 free slots.
	 *
	 * @param int $x Slot X position (0–100).
	 * @return string
	 */
	private function hover_slot_text_align( $x ) {
		$x = (int) $x;
		if ( 50 === $x ) {
			return 'center';
		}
		return $x > 50 ? 'right' : 'left';
	}

	/**
	 * How many share-button widths a hover v2 free slot gives up while the
	 * collapsed share button shows in the tile's bottom-right corner.
	 *
	 * Only slots in the lower part of the tile (`HOVER_SHARE_BAND_MIN_Y`) can
	 * reach the button's band; higher slots keep their width. Centred copy narrows on both
	 * sides, left-anchored copy on its right side. Right-anchored copy ends at
	 * its x whatever its width, so narrowing would not move it; it keeps its
	 * width (the presets' right slots sit high, at x 88, y 16–46).
	 * Mirrored by `getSlotShareInset()` in the editor's `hoverSlotRails.js`.
	 *
	 * @param int $x Slot X position (0–100).
	 * @param int $y Slot Y position (0–100).
	 * @return int 0, 1 or 2.
	 */
	private function hover_slot_share_inset( $x, $y ) {
		$x = (int) $x;
		if ( (int) $y < self::HOVER_SHARE_BAND_MIN_Y || $x > 50 ) {
			return 0;
		}
		return 50 === $x ? 2 : 1;
	}

	/**
	 * Placement variables for the hover v2 free-slot text stack (`_hover-v2.scss`).
	 *
	 * The stack is one grid over the tile: each slot sits on its own row line,
	 * and the gaps between the lines come from the slot heights in stack order.
	 * CSS cannot sort, so the sorted heights and each slot's grid row are
	 * computed here: `--modula-hover-row-y-{1,2,3}` (unitless % of the tile
	 * height) and `--modula-hover-slot-row-{slot}` (2, 4 or 6; the odd rows are
	 * the gaps). `--modula-hover-slot-share-inset-{slot}` is
	 * `hover_slot_share_inset()`. Then `hover_scrim_style()`. Mirrored by
	 * `buildHoverSlotStackStyleVars()` in the editor's `hoverSlotRails.js`.
	 *
	 * @param array<string, array{x: int, y: int}> $pos        Clamped slot positions.
	 * @param string[]                             $slot_order Slot keys, top to bottom.
	 * @return string Inline CSS declarations.
	 */
	private function hover_slot_stack_style( $pos, $slot_order ) {
		$style = '';
		foreach ( $slot_order as $i => $slot_key ) {
			$style .= sprintf(
				'--modula-hover-row-y-%1$d:%2$d;--modula-hover-slot-row-%3$s:%4$d;--modula-hover-slot-share-inset-%3$s:%5$d;',
				$i + 1,
				$pos[ $slot_key ]['y'],
				$slot_key,
				2 + ( 2 * $i ),
				$this->hover_slot_share_inset( $pos[ $slot_key ]['x'], $pos[ $slot_key ]['y'] )
			);
		}
		return $style . $this->hover_scrim_style( $pos, $slot_order );
	}

	/**
	 * Grid rows of the hover v2 text scrim (`_hover-v2.scss`). While both title
	 * and caption show, the title's band covers both and the caption's is off,
	 * so the scrim never darkens twice: `--modula-hover-scrim-title-rows`. A
	 * layer shown alone covers `--modula-hover-scrim-{title,caption}-only-rows`.
	 *
	 * Title and caption on neighbouring rows, close together
	 * (`HOVER_SCRIM_JOIN_MAX_DY`), get a band around their rows. Text at the
	 * bottom edge (the simple moves' 70 / 84, `HOVER_SCRIM_BOTTOM_EDGE_MIN_Y`)
	 * or farther apart gets one scrim from the tile edge nearer the text
	 * block's middle (`1 / …` or `… / -1`), past the farther text row.
	 * Mirrored by `buildHoverScrimStyleVars()` in `hoverSlotRails.js`.
	 *
	 * @param array<string, array{x: int, y: int}> $pos        Clamped slot positions.
	 * @param string[]                             $slot_order Slot keys, top to bottom.
	 * @return string Inline CSS declarations.
	 */
	private function hover_scrim_style( $pos, $slot_order ) {
		$title_row   = 2 + ( 2 * (int) array_search( 'title', $slot_order, true ) );
		$caption_row = 2 + ( 2 * (int) array_search( 'caption', $slot_order, true ) );
		$title_y     = (int) $pos['title']['y'];
		$caption_y   = (int) $pos['caption']['y'];
		$joined      = 2 === abs( $title_row - $caption_row )
			&& abs( $title_y - $caption_y ) <= self::HOVER_SCRIM_JOIN_MAX_DY;
		$top_row     = min( $title_row, $caption_row );
		$bottom_row  = max( $title_row, $caption_row );

		$text_in_top_half = ( $title_y + $caption_y ) / 2 <= self::HOVER_SCRIM_TOP_EDGE_MAX_MID_Y;
		$at_bottom_edge   = max( $title_y, $caption_y ) >= self::HOVER_SCRIM_BOTTOM_EDGE_MIN_Y;

		if ( $joined && ! $at_bottom_edge ) {
			$both_rows    = $top_row . ' / ' . ( $bottom_row + 1 );
			$title_rows   = (string) $title_row;
			$caption_rows = (string) $caption_row;
		} elseif ( $text_in_top_half ) {
			$both_rows    = '1 / ' . ( $bottom_row + 1 );
			$title_rows   = '1 / ' . ( $title_row + 1 );
			$caption_rows = '1 / ' . ( $caption_row + 1 );
		} else {
			$both_rows    = $top_row . ' / -1';
			$title_rows   = $title_row . ' / -1';
			$caption_rows = $caption_row . ' / -1';
		}

		return sprintf(
			'--modula-hover-scrim-title-rows:%s;--modula-hover-scrim-title-only-rows:%s;--modula-hover-scrim-caption-only-rows:%s;',
			$both_rows,
			$title_rows,
			$caption_rows
		);
	}

	/**
	 * Process hover effects
	 *
	 * @param array $item_data Item data
	 * @param array $settings  Gallery settings
	 * @return array Modified item data
	 */
	private function process_hover_effects( $item_data, $settings ) {
		$builder = isset( $settings['hover_builder'] ) && is_array( $settings['hover_builder'] )
			? $settings['hover_builder']
			: null;

		if ( null === $builder ) {
			return $item_data;
		}

		$caption_below = $this->is_caption_below_image( $settings );
		if ( $caption_below ) {
			$item_data['item_classes'][] = 'modula-caption-below-image';
		}

		$item_data['item_classes'][] = 'modula-hover-v2';

		$card_raw = isset( $builder['cardTreatment'] ) ? $builder['cardTreatment'] : ( isset( $builder['cardtreatment'] ) ? $builder['cardtreatment'] : 'none' );
		$card     = sanitize_key( (string) $card_raw );
		$dim_raw  = isset( $builder['dimOverlay'] ) ? $builder['dimOverlay'] : ( isset( $builder['dimoverlay'] ) ? $builder['dimoverlay'] : false );
		$dim_on   = ( true === $dim_raw || 1 === $dim_raw || '1' === (string) $dim_raw );
		if ( 'dim' === $card ) {
			$dim_on = true;
			$card   = 'none';
		}
		if ( '' !== $card && 'none' !== $card ) {
			$item_data['item_classes'][] = 'modula-hover-card--' . $card;
		}
		$graphic_raw = isset( $builder['graphicElement'] ) ? $builder['graphicElement'] : 'none';
		$graphic     = sanitize_key( (string) $graphic_raw );
		if ( 'none' !== $graphic && in_array( $graphic, \Modula\V2\Motion\Animation_Catalog::builder_field_ids( 'graphicElement' ), true ) ) {
			$item_data['item_classes'][] = 'modula-hover-graphic--' . $graphic;
			$graphic_visibility_raw      = isset( $builder['graphicVisibility'] ) ? $builder['graphicVisibility'] : 'on-hover';
			$graphic_visibility          = sanitize_key( (string) $graphic_visibility_raw );
			if ( 'always' === $graphic_visibility ) {
				$item_data['item_classes'][] = 'modula-hover-graphic-visibility--always';
			}
		}
		if ( $dim_on ) {
			$item_data['item_classes'][] = 'modula-hover-card--dim-addon';
		}

		$slots = array( 'title', 'caption', 'social' );
		foreach ( $slots as $slot ) {
			if ( $caption_below && in_array( $slot, array( 'title', 'caption' ), true ) ) {
				continue;
			}
			$key            = 'title' === $slot ? 'titleEnter' : ( 'caption' === $slot ? 'captionEnter' : 'socialEnter' );
			$key_legacy     = strtolower( $key );
			$ent_raw        = isset( $builder[ $key ] ) ? $builder[ $key ] : ( isset( $builder[ $key_legacy ] ) ? $builder[ $key_legacy ] : 'fade' );
			$ent            = sanitize_key( (string) $ent_raw );
			$visibility_key = $slot . 'Visibility';
			$visibility_raw = isset( $builder[ $visibility_key ] ) ? $builder[ $visibility_key ] : 'on-hover';
			$visibility     = sanitize_key( (string) $visibility_raw );
			if ( 'on-hover' === $visibility ) {
				$item_data['item_classes'][] = 'modula-hover-visibility--' . $slot . '--on-hover';
			} elseif ( in_array( $visibility, array( 'always', 'hide-on-hover', 'hidden' ), true ) ) {
				$item_data['item_classes'][] = 'modula-hover-visibility--' . $slot . '--' . $visibility;
			}
			if ( 'on-hover' === $visibility && '' !== $ent && 'none' !== $ent ) {
				$item_data['item_classes'][] = 'modula-hover-enter--' . $slot . '--' . $ent;
			}
			if ( 'hide-on-hover' === $visibility && '' !== $ent && 'none' !== $ent ) {
				$item_data['item_classes'][] = 'modula-hover-exit--' . $slot . '--' . $ent;
			}
		}

		$defaults_pos = \Modula\V2\Settings\Adapter::default_hover_builder()['slotPositions'];
		$raw_pos      = array();
		if ( isset( $builder['slotPositions'] ) && is_array( $builder['slotPositions'] ) ) {
			$raw_pos = $builder['slotPositions'];
		} elseif ( isset( $builder['slotpositions'] ) && is_array( $builder['slotpositions'] ) ) {
			$raw_pos = $builder['slotpositions'];
		}
		$pos = array();
		foreach ( $defaults_pos as $sk => $def ) {
			$cell       = isset( $raw_pos[ $sk ] ) && is_array( $raw_pos[ $sk ] ) ? $raw_pos[ $sk ] : array();
			$x          = isset( $cell['x'] ) ? absint( $cell['x'] ) : $def['x'];
			$y          = isset( $cell['y'] ) ? absint( $cell['y'] ) : $def['y'];
			$pos[ $sk ] = array(
				'x' => min( 100, max( 0, $x ) ),
				'y' => min( 100, max( 0, $y ) ),
			);
		}
		$anchor_title   = $this->hover_slot_anchor_percent( $pos['title']['x'] );
		$anchor_caption = $this->hover_slot_anchor_percent( $pos['caption']['x'] );
		$anchor_social  = $this->hover_slot_anchor_percent( $pos['social']['x'] );
		$max_title      = $this->hover_slot_max_width_percent( $pos['title']['x'] );
		$max_caption    = $this->hover_slot_max_width_percent( $pos['caption']['x'] );
		$max_social     = $this->hover_slot_max_width_percent( $pos['social']['x'] );
		$align_title    = $this->hover_slot_text_align( $pos['title']['x'] );
		$align_caption  = $this->hover_slot_text_align( $pos['caption']['x'] );
		$align_social   = $this->hover_slot_text_align( $pos['social']['x'] );
		$slot_order     = array( 'title', 'caption', 'social' );
		usort(
			$slot_order,
			static function ( $a, $b ) use ( $pos ) {
				$ay = isset( $pos[ $a ]['y'] ) ? (int) $pos[ $a ]['y'] : 50;
				$by = isset( $pos[ $b ]['y'] ) ? (int) $pos[ $b ]['y'] : 50;
				if ( $ay !== $by ) {
					return $ay <=> $by;
				}
				$ax = isset( $pos[ $a ]['x'] ) ? (int) $pos[ $a ]['x'] : 50;
				$bx = isset( $pos[ $b ]['x'] ) ? (int) $pos[ $b ]['x'] : 50;
				return $ax <=> $bx;
			}
		);
		$ord = array(
			'title'   => 0,
			'caption' => 1,
			'social'  => 2,
		);
		foreach ( $slot_order as $i => $slot_key ) {
			$ord[ $slot_key ] = (int) $i;
		}
		$defaults                    = \Modula\V2\Settings\Adapter::default_hover_builder();
		$card_duration_ms            = min( 1200, max( 120, absint( isset( $builder['cardEnterDurationMs'] ) ? $builder['cardEnterDurationMs'] : $defaults['cardEnterDurationMs'] ) ) );
		$card_delay_ms               = min( 600, max( 0, absint( isset( $builder['cardEnterDelayMs'] ) ? $builder['cardEnterDelayMs'] : $defaults['cardEnterDelayMs'] ) ) );
		$title_duration_ms           = min( 1200, max( 120, absint( isset( $builder['titleEnterDurationMs'] ) ? $builder['titleEnterDurationMs'] : $defaults['titleEnterDurationMs'] ) ) );
		$caption_duration_ms         = min( 1200, max( 120, absint( isset( $builder['captionEnterDurationMs'] ) ? $builder['captionEnterDurationMs'] : $defaults['captionEnterDurationMs'] ) ) );
		$social_duration_ms          = min( 1200, max( 120, absint( isset( $builder['socialEnterDurationMs'] ) ? $builder['socialEnterDurationMs'] : $defaults['socialEnterDurationMs'] ) ) );
		$title_delay_base            = min( 600, max( 0, absint( isset( $builder['titleEnterDelayMs'] ) ? $builder['titleEnterDelayMs'] : $defaults['titleEnterDelayMs'] ) ) );
		$caption_delay_base          = min( 600, max( 0, absint( isset( $builder['captionEnterDelayMs'] ) ? $builder['captionEnterDelayMs'] : $defaults['captionEnterDelayMs'] ) ) );
		$social_delay_base           = min( 600, max( 0, absint( isset( $builder['socialEnterDelayMs'] ) ? $builder['socialEnterDelayMs'] : $defaults['socialEnterDelayMs'] ) ) );
		$title_stagger_ms            = min( 300, max( 0, absint( isset( $builder['titleEnterStaggerMs'] ) ? $builder['titleEnterStaggerMs'] : $defaults['titleEnterStaggerMs'] ) ) );
		$caption_stagger_ms          = min( 300, max( 0, absint( isset( $builder['captionEnterStaggerMs'] ) ? $builder['captionEnterStaggerMs'] : $defaults['captionEnterStaggerMs'] ) ) );
		$social_stagger_ms           = min( 300, max( 0, absint( isset( $builder['socialEnterStaggerMs'] ) ? $builder['socialEnterStaggerMs'] : $defaults['socialEnterStaggerMs'] ) ) );
		$delay_title_ms              = $title_delay_base + ( $title_stagger_ms * $ord['title'] );
		$delay_caption_ms            = $caption_delay_base + ( $caption_stagger_ms * $ord['caption'] );
		$delay_social_ms             = $social_delay_base + ( $social_stagger_ms * $ord['social'] );
		$item_data['item_classes'][] = 'modula-hover-v2--free-slots';
		$free                        = sprintf(
			'--modula-hover-ord-title:%d;--modula-hover-ord-caption:%d;--modula-hover-ord-social:%d;--modula-hover-card-enter-duration:%dms;--modula-hover-card-enter-delay:%dms;--modula-hover-enter-duration-title:%dms;--modula-hover-enter-duration-caption:%dms;--modula-hover-enter-duration-social:%dms;--modula-hover-enter-delay-title:%dms;--modula-hover-enter-delay-caption:%dms;--modula-hover-enter-delay-social:%dms;--modula-hover-slot-title-x:%d%%;--modula-hover-slot-title-y:%d%%;--modula-hover-slot-caption-x:%d%%;--modula-hover-slot-caption-y:%d%%;--modula-hover-slot-social-x:%d%%;--modula-hover-slot-social-y:%d%%;--modula-hover-slot-anchor-title:%s;--modula-hover-slot-anchor-caption:%s;--modula-hover-slot-anchor-social:%s;--modula-hover-slot-max-width-title:%d%%;--modula-hover-slot-max-width-caption:%d%%;--modula-hover-slot-max-width-social:%d%%;--modula-hover-slot-text-align-title:%s;--modula-hover-slot-text-align-caption:%s;--modula-hover-slot-text-align-social:%s;',
			$ord['title'],
			$ord['caption'],
			$ord['social'],
			$card_duration_ms,
			$card_delay_ms,
			$title_duration_ms,
			$caption_duration_ms,
			$social_duration_ms,
			$delay_title_ms,
			$delay_caption_ms,
			$delay_social_ms,
			$pos['title']['x'],
			$pos['title']['y'],
			$pos['caption']['x'],
			$pos['caption']['y'],
			$pos['social']['x'],
			$pos['social']['y'],
			$anchor_title,
			$anchor_caption,
			$anchor_social,
			$max_title,
			$max_caption,
			$max_social,
			$align_title,
			$align_caption,
			$align_social
		) . $this->hover_slot_stack_style( $pos, $slot_order );
		if ( isset( $item_data['item_attributes']['style'] ) && is_string( $item_data['item_attributes']['style'] ) && '' !== $item_data['item_attributes']['style'] ) {
			$item_data['item_attributes']['style'] = rtrim( $item_data['item_attributes']['style'], ';' ) . ';' . $free;
		} else {
			$item_data['item_attributes']['style'] = $free;
		}

		return $item_data;
	}

	/**
	 * Whether title/caption render below the image tile (not in hover overlay).
	 *
	 * @param array $settings Gallery settings (flat).
	 * @return bool
	 */
	private function is_caption_below_image( $settings ) {
		$type = isset( $settings['type'] ) ? sanitize_key( (string) $settings['type'] ) : '';
		if ( in_array( $type, array( 'story', 'bnb', 'parallax-masonry' ), true ) ) {
			return false;
		}

		$placement = isset( $settings['contentPlacement'] ) ? sanitize_key( (string) $settings['contentPlacement'] ) : 'inside-image';
		return 'below-image' === $placement;
	}

	/**
	 * Process custom grid attributes
	 *
	 * @param array $item_data Item data
	 * @param array $image     Image data
	 * @param array $settings  Gallery settings
	 * @return array Modified item data
	 */
	private function process_custom_grid( $item_data, $image, $settings ) {
		if ( 'custom-grid' !== $settings['type'] ) {
			return $item_data;
		}

		$span_w = isset( $image['width'] ) ? absint( $image['width'] ) : 2;
		$span_h = isset( $image['height'] ) ? absint( $image['height'] ) : 2;

		$item_data['width']                          = $span_w;
		$item_data['height']                         = $span_h;
		$item_data['item_attributes']['data-width']  = $span_w;
		$item_data['item_attributes']['data-height'] = $span_h;

		return $item_data;
	}

	/**
	 * Process grid-specific settings (crop, custom size)
	 *
	 * @param array $item_data Item data
	 * @param array $image     Image data
	 * @param array $settings  Gallery settings
	 * @return array Modified item data
	 */
	private function process_grid_settings( $item_data, $image, $settings ) {
		$type = $settings['type'] ?? 'creative-gallery';

		if ( ! in_array( $type, self::GRID_SETTINGS_GALLERY_TYPES, true ) ) {
			return $item_data;
		}

		// Custom grid size flag
		if ( 'custom' === $settings['grid_image_size'] ) {
			$item_data['custom_grid'] = true;
		}

		// Crop settings
		if ( 'custom-grid' !== $type ) {
			if ( isset( $settings['grid_image_crop'] ) && '1' === $settings['grid_image_crop'] ) {
				$item_data['crop'] = true;
			}
		} elseif ( isset( $settings['img_crop'] ) && '1' === $settings['img_crop'] ) {
			$item_data['crop'] = true;
		}

		return $item_data;
	}
}
