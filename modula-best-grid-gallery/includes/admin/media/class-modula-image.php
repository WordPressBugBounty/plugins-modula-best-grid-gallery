<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Modula_Image {

	public function __construct() {}

	/**
	 * Helper method to return the image size depending on image orientation( landscape/portrait ).
	 *
	 * @param int    $id The image ID.
	 * @param string $type
	 * @param array  $sizes
	 * @param        $crop
	 *
	 * @return WP_Error|string Return WP_Error on error, array of data on success.
	 * @since 2.0.0
	 *
	 */
	public function get_image_size( $id, $type = 'creative-gallery', $sizes = array(), $crop = false ) {

		$image_full = wp_get_attachment_image_src( $id, 'full' );

		if ( $image_full && Modula_Storage_Image::is_on_storage( $id ) ) {
			return $this->get_storage_image_size( $id, $image_full, $sizes, $crop );
		}

		if ( $image_full ) {
			$return = array(
				'url' => $image_full[0],
			);

			// One list with the item processor's resize step (both always loaded by Modula_Dependency_Loader::load_all()).
			if ( in_array( $type, Modula_Item_Data_Processor::RESIZED_GALLERY_TYPES, true ) ) {
				if ( is_array( $sizes ) && ! empty( $sizes ) ) {
					$size_width  = isset( $sizes['width'] ) ? $sizes['width'] : 0;
					$size_height = isset( $sizes['height'] ) ? $sizes['height'] : 0;

					if ( ! $crop ) {
						$ratio  = (float) ( (int) $image_full[1] / (int) $image_full[2] );
						$width  = absint( $size_width );
						$height = absint( $size_height );

						if ( 0 === $width || 0 === $height ) {
							if ( 0 === $width ) {
								$width = $height * $ratio;
							} else {
								$height = $width / $ratio;
							}
						} elseif ( $size_width / $size_height !== $image_full[1] / $image_full[2] ) {
							if ( $size_width <= $size_height ) {
								$height = $size_width / $ratio;
							} else {
								$width = $size_height * $ratio;
							}
						}

						if ( $width > $image_full[1] || $height > $image_full[2] ) {
							$return['width']  = $image_full[1];
							$return['height'] = $image_full[2];
						} else {
							$return['width']  = (int) $width;
							$return['height'] = (int) $height;
						}
					} elseif ( $size_width > $image_full[1] || $size_height > $image_full[2] ) {
						$return['width']  = $image_full[1];
						$return['height'] = $image_full[2];
					} else {
						$return['width']  = $size_width;
						$return['height'] = $size_height;
					}
				} else {
					$image_sizes = wp_get_attachment_image_src( $id, $sizes );

					if ( $image_sizes ) {
						$return['width']     = $image_sizes[1];
						$return['height']    = $image_sizes[2];
						$return['thumb_url'] = $image_sizes[0];
					}
				}
			} else {
				$return = apply_filters( "modula_resize_image_{$type}", $return, $id, $sizes, $crop );
			}

			if ( ! is_array( $return ) ) {
				$return = array(
					'url' => $image_full[0],
				);
			}

			if ( ! isset( $return['width'], $return['height'] ) ) {
				$return['width']  = (int) $image_full[1];
				$return['height'] = (int) $image_full[2];
			}

			return $return;
		} else {
			return new WP_Error( 'modula-gallery-error-no-url', esc_html__( 'No image with this ID.', 'modula-best-grid-gallery' ) );
		}
	}

	/**
	 * `get_image_size()` for an image on storage: no Modula crop, whatever the
	 * layout's crop setting; the tile shows the closest WordPress size in the
	 * bucket (`thumb_url`, with that size's own dimensions). `url` stays the
	 * full image, as for a local image. `on_storage` tells callers there is
	 * nothing to resize.
	 *
	 * @param int          $id         Attachment id.
	 * @param array        $image_full `wp_get_attachment_image_src( $id, 'full' )`.
	 * @param string|array $sizes      Size name, or `array( 'width', 'height' )`.
	 * @param bool         $crop       Whether the layout would crop to the box; without a crop
	 *                                 the box is first fitted to the image, as for a local image.
	 * @return array{url: string, thumb_url: string, width: int, height: int, on_storage: true}
	 */
	private function get_storage_image_size( $id, array $image_full, $sizes, $crop ) {
		if ( is_array( $sizes ) && ! empty( $sizes ) ) {
			$size = $crop ? $sizes : self::fit_box_to_image( $sizes, (int) $image_full[1], (int) $image_full[2] );
		} else {
			$size = is_string( $sizes ) && '' !== $sizes ? $sizes : 'full';
		}
		$thumbnail = Modula_Storage_Image::thumbnail( $id, $size );
		if ( null === $thumbnail ) {
			$thumbnail = array(
				'url'    => $image_full[0],
				'width'  => (int) $image_full[1],
				'height' => (int) $image_full[2],
			);
		}
		return array(
			'url'        => $image_full[0],
			'thumb_url'  => $thumbnail['url'],
			'width'      => $thumbnail['width'],
			'height'     => $thumbnail['height'],
			'on_storage' => true,
		);
	}

	/**
	 * The part of an uncropped box the image fills, as get_image_size() sizes a
	 * local image without a crop: the box's shorter side keeps its length.
	 *
	 * @param array $box          `array( 'width' => int, 'height' => int )`; 0 means any.
	 * @param int   $image_width  Image width; 0 when unknown.
	 * @param int   $image_height Image height; 0 when unknown.
	 * @return array{width: int, height: int}
	 */
	private static function fit_box_to_image( array $box, $image_width, $image_height ) {
		$width  = absint( $box['width'] ?? 0 );
		$height = absint( $box['height'] ?? 0 );
		if ( $width <= 0 || $height <= 0 || $image_width <= 0 || $image_height <= 0 ) {
			return array(
				'width'  => $width,
				'height' => $height,
			);
		}
		$ratio = $image_width / $image_height;
		if ( $width <= $height ) {
			$height = (int) round( $width / $ratio );
		} else {
			$width = (int) round( $height * $ratio );
		}
		return array(
			'width'  => $width,
			'height' => $height,
		);
	}

	/**
	 * Helper method to return common information about an image.
	 *
	 * @since 2.0.0
	 *
	 * @param array $args      List of resizing args to expand for gathering info.
	 * @return WP_Error|string Return WP_Error on error, array of data on success.
	 */
	public function get_image_info( $args ) {

		// Unpack arguments.
		list($url, $width, $height, $crop, $align, $quality, $retina, $data) = $args;

		// Return an error if no URL is present.
		if ( empty( $url ) ) {
			return new WP_Error( 'modula-gallery-error-no-url', esc_html__( 'No image URL specified for cropping.', 'modula-best-grid-gallery' ) );
		}

		$file_path = self::upload_file_path( $url );

		// Not in uploads, or not on disk: the caller keeps the original URL.
		if ( '' === $file_path || ! is_file( $file_path ) ) {
			return new WP_Error( 'modula-gallery-error-no-file', esc_html__( 'No file could be found for the image URL specified.', 'modula-best-grid-gallery' ) );
		}

		// Get original image size.
		$size = @getimagesize( $file_path );

		// If no size data obtained, return an error.
		if ( ! $size ) {
			return new WP_Error( 'modula-gallery-error-no-size', esc_html__( 'The dimensions of the original image could not be retrieved for cropping.', 'modula-best-grid-gallery' ) );
		}

		// Set original width and height.
		list($orig_width, $orig_height, $orig_type) = $size;

		// Generate width or height if not provided.
		if ( $width && ! $height ) {
			$height = floor( $orig_height * ( $width / $orig_width ) );
		} elseif ( $height && ! $width ) {
			$width = floor( $orig_width * ( $height / $orig_height ) );
		} elseif ( ! $width && ! $height ) {
			return new WP_Error( 'modula-gallery-error-no-size', esc_html__( 'The dimensions of the original image could not be retrieved for cropping.', 'modula-best-grid-gallery' ) );
		}

		// Allow for different retina image sizes.
		$retina = $retina ? ( true === $retina ? 2 : $retina ) : 1;

		// Destination width and height variables
		$dest_width  = $width * $retina;
		$dest_height = $height * $retina;

		// Some additional info about the image.
		$info = pathinfo( $file_path );
		$dir  = $info['dirname'];
		$ext  = $info['extension'];
		$name = wp_basename( $file_path, ".$ext" );

		// Suffix applied to filename
		$suffix = "{$dest_width}x{$dest_height}";

		// Set alignment information on the file.
		if ( $crop ) {
			$suffix .= ( $align ) ? "_{$align}" : '_c';
		}
		// Native WordPress encoding must not reuse an existing quality-100 file.
		// Keep the legacy cache and its callers unchanged.
		if ( null === $quality ) {
			$suffix .= '_wp';
		}

		// The editor's save() may rename the extension; predict the file it writes.
		$crop_ext       = self::crop_extension( $file_path );
		$dest_file_name = "{$dir}/{$name}-{$suffix}.{$crop_ext}";

		// Return the info. `ext` is the crop's extension, so name-suffix.ext is the crop file.
		$info = array(
			'dir'            => $dir,
			'name'           => $name,
			'ext'            => $crop_ext,
			'suffix'         => $suffix,
			'orig_width'     => $orig_width,
			'orig_height'    => $orig_height,
			'orig_type'      => $orig_type,
			'dest_width'     => $dest_width,
			'dest_height'    => $dest_height,
			'file_path'      => $file_path,
			'dest_file_name' => $dest_file_name,
		);

		return $info;
	}

	/**
	 * The file behind an image URL in this site's uploads: the path of the
	 * uploads base URL maps to the uploads base directory (on a multisite
	 * sub-site, its own). Scheme, host and query string are ignored, so an
	 * http/https or language-domain variant maps too; resize_image() has
	 * already checked that the URL belongs to the site.
	 *
	 * @param string $url Image URL.
	 * @return string The file path, or '' when the URL is not under uploads.
	 */
	private static function upload_file_path( $url ) {
		$uploads = wp_upload_dir();
		if ( ! empty( $uploads['error'] ) ) {
			return '';
		}

		$base_path = rtrim( self::url_path( $uploads['baseurl'] ), '/' ) . '/';
		$url_path  = self::url_path( $url );
		if ( 0 !== strpos( $url_path, $base_path ) ) {
			return '';
		}

		$relative = substr( $url_path, strlen( $base_path ) );
		// A ".." segment climbs out, whether separated by "/" or by "\" (a folder separator on Windows).
		if ( '' === $relative || 1 === preg_match( '#(^|[/\\\\])\.\.([/\\\\]|$)#', $relative ) ) {
			return '';
		}

		return rtrim( $uploads['basedir'], '/\\' ) . '/' . $relative;
	}

	/**
	 * @param string $url URL.
	 * @return string Its path, or '' when it has none.
	 */
	private static function url_path( $url ) {
		$parts = wp_parse_url( $url );
		return ( is_array( $parts ) && isset( $parts['path'] ) ) ? (string) $parts['path'] : '';
	}

	/**
	 * Method for cropping & resize images.
	 *
	 * Runs for every image on every page view, so an image that needs no new
	 * file is answered from disk: the attachment lookup reads every
	 * `_wp_attached_file` row, and only generating a crop needs it or the lock.
	 *
	 * @since 2.0.0
	 *
	 * @param string $url      The URL of the image to resize.
	 * @param int $width       The width for cropping the image.
	 * @param int $height      The height for cropping the image.
	 * @param bool $crop       Whether or not to crop the image (default yes).
	 * @param string $align    The crop position alignment.
	 * @param int|null $quality Encoding quality; null uses the site's WordPress defaults and filters.
	 * @param bool $retina     Whether or not to make a retina copy of image.
	 * @param array $data      Array of gallery data (optional).
	 * @param bool $force_overwrite      Forces an overwrite even if the thumbnail already exists (useful for applying watermarks)
	 * @return WP_Error|string|array WP_Error on error, the URL unchanged when it is not this site's,
	 *                               else array( 'resized_url' => string, 'image_info' => array ).
	 */
	public function resize_image( $url, $width = null, $height = null, $crop = false, $align = 'c', $quality = 100, $retina = false, $data = array(), $force_overwrite = false ) {
		// Get common vars.
		$args = array( $url, $width, $height, $crop, $align, $quality, $retina, $data );

		// Filter args
		$args = apply_filters( 'modula_gallery_resize_image_args', $args );

		// Don't resize images that don't belong to this site's URL
		if ( ! self::is_site_url( $url ) ) {
			return $url;
		}

		$image_info = $this->get_image_info( $args );
		if ( is_wp_error( $image_info ) ) {
			return $image_info;
		}

		$existing = $force_overwrite ? null : self::existing_image( $url, $image_info );
		if ( null !== $existing ) {
			return $existing;
		}

		$attachment_id = self::attachment_id_by_url( $url );
		$generate      = function () use ( $url, $args, $crop, $align, $quality, $force_overwrite, $attachment_id ) {
			return $this->generate_image( $url, $args, $crop, $align, $quality, $force_overwrite, $attachment_id );
		};

		if ( ! $attachment_id || ! class_exists( '\WPChill\Folders\Mutation_Lock' ) ) {
			return $generate();
		}

		return \WPChill\Folders\Mutation_Lock::run(
			'attachment:' . $attachment_id,
			static function () use ( $generate, $attachment_id ) {
				// A replacement may have completed while this visitor waited.
				clean_post_cache( $attachment_id );
				return $generate();
			}
		);
	}

	/**
	 * @param string $url Image URL.
	 * @return int The attachment whose file it is, or 0. Slow on a large Media Library: `meta_value` has no index.
	 */
	private static function attachment_id_by_url( $url ) {
		global $wpdb;
		$upload_dir = wp_upload_dir();
		$relative   = str_replace( $upload_dir['baseurl'] . '/', '', $url );

		return (int) $wpdb->get_var( $wpdb->prepare( "SELECT post_id FROM $wpdb->postmeta WHERE meta_key = '_wp_attached_file' AND meta_value = %s", $relative ) );
	}

	/**
	 * The result for an image that needs no new file: the original already has
	 * the requested size, or its crop is on disk.
	 *
	 * @param string $url        Image URL.
	 * @param array  $image_info From get_image_info().
	 * @return array|null resize_image()'s result, or null when the crop has to be generated.
	 */
	private static function existing_image( $url, array $image_info ) {
		if ( $image_info['orig_width'] === $image_info['dest_width'] && $image_info['orig_height'] === $image_info['dest_height'] ) {
			return array(
				'resized_url' => $url,
				'image_info'  => $image_info,
			);
		}

		if ( ! file_exists( $image_info['dest_file_name'] ) ) {
			return null;
		}

		return array(
			'resized_url' => str_replace( basename( $url ), basename( $image_info['dest_file_name'] ), $url ),
			'image_info'  => $image_info,
		);
	}

	/**
	 * @param string $url Image URL.
	 * @return bool Whether it belongs to this site, in any of its languages.
	 */
	private static function is_site_url( $url ) {
		// Strip ?lang=fr from blog's URL - WPML adds this on
		// and means our next statement fails
		if ( is_multisite() ) {
			$site_url = preg_replace( '/\?.*/', '', network_site_url() );
		} else {
			$site_url = preg_replace( '/\?.*/', '', get_bloginfo( 'url' ) );
		}

		// WPML check - if there is a /fr or any domain in the url, then remove that from the $site_url
		if ( defined( 'ICL_LANGUAGE_CODE' ) ) {
			if ( strpos( $site_url, '/' . ICL_LANGUAGE_CODE ) !== false ) {
				$site_url = str_replace( '/' . ICL_LANGUAGE_CODE, '', $site_url );
			}
		}

		if ( function_exists( 'trp_get_url_for_language' ) ) {
			$current_lang = function_exists( 'trp_get_current_language' ) ? trp_get_current_language() : '';
			if ( strpos( $site_url, '/' . $current_lang ) !== false ) {
				$site_url = str_replace( '/' . $current_lang, '', $site_url );
			}
		}

		return strpos( $url, $site_url ) !== false;
	}

	/**
	 * Generate a crop and record it on its attachment. For an attachment this
	 * runs under its lock, so the file is measured and the crop looked for again:
	 * either may have changed during the wait.
	 *
	 * @param string   $url             Image URL.
	 * @param array    $args            Filtered arguments for get_image_info().
	 * @param bool     $crop            Whether to crop or only resize.
	 * @param string   $align           The crop position alignment.
	 * @param int|null $quality         Encoding quality; null uses the site's defaults.
	 * @param bool     $force_overwrite Generate even when the crop exists.
	 * @param int      $attachment_id   Attachment to record the crop on; 0 for none.
	 * @return WP_Error|array resize_image()'s result.
	 */
	private function generate_image( $url, array $args, $crop, $align, $quality, $force_overwrite, $attachment_id ) {
		$image_info = $this->get_image_info( $args );
		if ( is_wp_error( $image_info ) ) {
			return $image_info;
		}

		$existing = $force_overwrite ? null : self::existing_image( $url, $image_info );
		if ( null !== $existing ) {
			return $existing;
		}

		// Load the WordPress image editor.
		$editor = wp_get_image_editor( $image_info['file_path'] );

		// If an editor cannot be found, the user needs to have GD or Imagick installed.
		if ( is_wp_error( $editor ) ) {
			return new WP_Error( 'modula-gallery-error-no-editor', esc_html__( 'No image editor could be selected. Please verify with your webhost that you have either the GD or Imagick image library compiled with your PHP install on your server.', 'modula-best-grid-gallery' ) );
		}

		// Set the image editor quality.
		if ( null !== $quality ) {
			$editor->set_quality( $quality );
		}

		if ( $crop ) {
			list( $src_x, $src_y, $src_w, $src_h ) = self::crop_source_area( $image_info, $align );
			$editor->crop( $src_x, $src_y, $src_w, $src_h, $image_info['dest_width'], $image_info['dest_height'] );
		} else {
			// Just resize the image.
			$editor->resize( $image_info['dest_width'], $image_info['dest_height'] );
		}
		if ( null === $quality ) {
			// Native quality filters receive the output dimensions, as in WP resizing.
			$editor->set_quality();
		}

		// Save the image.
		$saved = $editor->save( $image_info['dest_file_name'] );

		// Print possible out of memory errors.
		if ( is_wp_error( $saved ) ) {
			wp_delete_file( $image_info['dest_file_name'] );
			return $saved;
		}

		// Add the resized dimensions and alignment to original image metadata, so the images
		// can be deleted when the original image is delete from the Media Library.
		if ( $attachment_id ) {
			$this->record_crop_suffix( $attachment_id, $image_info['suffix'] );
		}

		return array(
			'resized_url' => str_replace( basename( $url ), basename( $saved['path'] ), $url ),
			'image_info'  => $image_info,
		);
	}

	/**
	 * The area of the original that fills the crop's proportions.
	 *
	 * @param array  $image_info From get_image_info().
	 * @param string $align      The crop position alignment.
	 * @return array Source x, y, width and height.
	 */
	private static function crop_source_area( array $image_info, $align ) {
		$orig_width  = $image_info['orig_width'];
		$orig_height = $image_info['orig_height'];

		$src_x = 0;
		$src_y = 0;
		$src_w = $orig_width;
		$src_h = $orig_height;

		$cmp_x = $orig_width / $image_info['dest_width'];
		$cmp_y = $orig_height / $image_info['dest_height'];

		// Calculate x or y coordinate and width or height of source
		if ( $cmp_x > $cmp_y ) {
			$src_w = round( $orig_width / $cmp_x * $cmp_y );
			$src_x = round( ( $orig_width - ( $orig_width / $cmp_x * $cmp_y ) ) / 2 );
		} elseif ( $cmp_y > $cmp_x ) {
			$src_h = round( $orig_height / $cmp_y * $cmp_x );
			$src_y = round( ( $orig_height - ( $orig_height / $cmp_y * $cmp_x ) ) / 2 );
		}

		// Positional cropping.
		if ( $align && 'c' !== $align ) {
			if ( strpos( $align, 't' ) !== false ) {
				$src_y = 0;
			}

			if ( strpos( $align, 'b' ) !== false ) {
				$src_y = $orig_height - $src_h;
			}

			if ( strpos( $align, 'l' ) !== false ) {
				$src_x = 0;
			}

			if ( strpos( $align, 'r' ) !== false ) {
				$src_x = $orig_width - $src_w;
			}
		}

		return array( $src_x, $src_y, $src_w, $src_h );
	}

	/**
	 * The extension the WordPress image editor saves a crop of this file under.
	 *
	 * Mirrors WP_Image_Editor::get_output_format() for a destination that keeps
	 * the original's extension: the extension is lowercased, and when the
	 * `image_editor_output_format` mapping converts the type (HEIC → JPEG by
	 * default since WP 6.7, JPEG → WebP on sites that filter it) and an editor
	 * can write the target type, the target type's default extension wins.
	 *
	 * @param string $file_path Path of the original image.
	 * @return string Extension without the leading dot.
	 */
	public static function crop_extension( $file_path ) {
		$extension = strtolower( pathinfo( $file_path, PATHINFO_EXTENSION ) );
		$filetype  = wp_check_filetype( $file_path );

		// WordPress < 5.8 has no output-format mapping.
		if ( empty( $filetype['type'] ) || ! function_exists( 'wp_get_default_extension_for_mime_type' ) ) {
			return $extension;
		}

		$output_mime = self::mapped_output_mime( $file_path, $filetype['type'] );
		if ( '' === $output_mime ) {
			return $extension;
		}

		$output_extension = wp_get_default_extension_for_mime_type( $output_mime );

		return $output_extension ? $output_extension : $extension;
	}

	/**
	 * Every path a crop of this file may sit at: the editor's current output
	 * path first, then the original-extension path crops used to be predicted
	 * at (legacy files, cleaned up alongside).
	 *
	 * @param string $file_path Path of the original image.
	 * @param string $suffix    Crop suffix as stored in `resized_images`.
	 * @return string[] Unique candidate paths.
	 */
	public static function crop_file_paths( $file_path, $suffix ) {
		$info       = pathinfo( $file_path );
		$extensions = array( self::crop_extension( $file_path ), pathinfo( $file_path, PATHINFO_EXTENSION ) );
		$paths      = array();

		foreach ( array_unique( $extensions ) as $extension ) {
			$paths[] = "{$info['dirname']}/{$info['filename']}-{$suffix}.{$extension}";
		}

		return $paths;
	}

	/**
	 * Adds a crop suffix to the `resized_images` list, keeping each suffix once.
	 *
	 * Duplicates written before the list was de-duplicated collapse here too.
	 *
	 * @param mixed  $suffixes Stored `resized_images` value.
	 * @param string $suffix   Crop suffix to record.
	 * @return string[] Unique suffixes, in first-seen order.
	 */
	public static function add_crop_suffix( $suffixes, $suffix ) {
		$suffixes   = is_array( $suffixes ) ? $suffixes : array();
		$suffixes[] = $suffix;

		return array_values( array_unique( $suffixes ) );
	}

	/**
	 * Records a crop suffix in the attachment metadata, writing only on change.
	 *
	 * @param int    $attachment_id Attachment the crop belongs to.
	 * @param string $suffix        Crop suffix.
	 * @return void
	 */
	private function record_crop_suffix( $attachment_id, $suffix ) {
		$metadata = wp_get_attachment_metadata( $attachment_id );
		if ( ! isset( $metadata['image_meta'] ) ) {
			return;
		}

		$current = isset( $metadata['image_meta']['resized_images'] ) ? $metadata['image_meta']['resized_images'] : array();
		$updated = self::add_crop_suffix( $current, $suffix );
		if ( $updated === $current ) {
			return;
		}

		$metadata['image_meta']['resized_images'] = $updated;
		wp_update_attachment_metadata( $attachment_id, $metadata );
	}

	/**
	 * The mime type `image_editor_output_format` converts this type to, when an
	 * editor can write it (the editor keeps the source type otherwise).
	 *
	 * @param string $file_path Path passed to the filter, as the editor does.
	 * @param string $mime_type Source mime type.
	 * @return string Target mime type, or '' when the type is not converted.
	 */
	private static function mapped_output_mime( $file_path, $mime_type ) {
		// WordPress 5.8–6.6 applied the filter inline with an empty default.
		$output_format = function_exists( 'wp_get_image_editor_output_format' )
			? wp_get_image_editor_output_format( $file_path, $mime_type )
			: apply_filters( 'image_editor_output_format', array(), $file_path, $mime_type ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- Core's filter, applied as the editor does.

		if ( ! is_array( $output_format ) || empty( $output_format[ $mime_type ] ) ) {
			return '';
		}

		$output_mime = $output_format[ $mime_type ];

		return self::editor_supports_mime( $output_mime ) ? $output_mime : '';
	}

	/**
	 * Whether an available image editor can write this mime type, once per request.
	 *
	 * @param string $mime_type Mime type.
	 * @return bool
	 */
	private static function editor_supports_mime( $mime_type ) {
		static $supported = array();

		if ( ! isset( $supported[ $mime_type ] ) ) {
			$supported[ $mime_type ] = wp_image_editor_supports( array( 'mime_type' => $mime_type ) );
		}

		return $supported[ $mime_type ];
	}
}
