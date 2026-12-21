<?php

/**
 * Modula v2 Shortcode.
 * Full shortcode implementation: reads from modula_settings_v2 and modula_images_v2 (JSON).
 * Fallback to legacy meta when v2 is empty.
 *
 * @package Modula
 */

namespace Modula\V2\Shortcode;

defined( 'ABSPATH' ) || exit;

/**
 * Class Shortcode
 *
 * Handles [modula] output: minimal HTML + JSON for modern frontend. Data from v2 JSON.
 */
class Shortcode {


	/** @var \Modula_Item_Data_Processor */
	private $item_processor;


	/**
	 * Constructor.
	 *
	 * @param bool $register_shortcode When false, only builds payloads (e.g. REST bootstrap) without registering [modula].
	 */
	public function __construct( $register_shortcode = true ) {
		$this->item_processor = new \Modula_Item_Data_Processor();
		add_filter( 'modula_shortcode_item_data', array( '\Modula_Item_Data_Processor', 'prepare_beta_responsive_images' ), 95, 4 );

		if ( ! $register_shortcode ) {
			return;
		}

		add_shortcode( 'modula', array( $this, 'render' ) );
		add_shortcode( 'Modula', array( $this, 'render' ) );

		add_action( 'modula_shortcode_after_items', 'modula_show_schemaorg', 90 );
	}

	/**
	 * Build the same JSON payload as the shortcode prints in the page (settings + items + metadata).
	 * Used by REST bootstrap so admin / JS can hydrate without inline JSON.
	 *
	 * @param int    $gallery_id Gallery post ID.
	 * @param string $align      Shortcode align attribute (optional).
	 * @param string $context    `public` (default) or `settings_editor` — editor preview: full item list, no filter/pagination UI data.
	 * @return array|null Gallery data array or null if settings are missing.
	 */
	public function get_bootstrap_payload( $gallery_id, $align = '', $context = 'public' ) {
		$settings = $this->get_gallery_settings( $gallery_id, $align );
		if ( empty( $settings ) ) {
			return null;
		}

		$shuffle_seed = null;
		$images       = $this->get_gallery_images( $gallery_id, $settings['flat'], $context, $shuffle_seed );
		if ( ! is_array( $images ) ) {
			$images = array();
		}

		return $this->build_gallery_data( $gallery_id, $settings, $images, $context, $shuffle_seed );
	}

	/**
	 * Render gallery shortcode.
	 *
	 * @param array $atts Shortcode attributes.
	 * @return string Gallery HTML.
	 */
	public function render( $atts ) {
		$given_atts = is_array( $atts ) ? $atts : array();
		$atts       = $this->parse_attributes( $given_atts );

		$gallery_id = $this->validate_gallery_id( $atts['id'] );
		if ( ! $gallery_id ) {
			\Modula_Debug_Log::log_failure(
				\Modula_Debug_Log::CHANNEL_SHORTCODE_BOOTSTRAP,
				'shortcode missing gallery id',
				array( 'error_code' => 'missing_id' )
			);
			return esc_html__( 'Gallery not found.', 'modula-best-grid-gallery' );
		}

		$gallery = $this->get_gallery_post( $gallery_id );
		if ( ! $gallery ) {
			\Modula_Debug_Log::log_failure(
				\Modula_Debug_Log::CHANNEL_SHORTCODE_BOOTSTRAP,
				'gallery post unavailable',
				array(
					'gallery_id' => $gallery_id,
					'error_code' => 'gallery_unavailable',
				)
			);
			return esc_html__( 'Gallery not found.', 'modula-best-grid-gallery' );
		}

		if ( ! \Modula_Helper::is_visitor_readable_gallery( $gallery ) ) {
			return \Modula_Helper::visitor_shortcode_unavailable_message( $gallery );
		}

		$settings = $this->get_gallery_settings( $gallery_id, $atts['align'], true, $given_atts );
		if ( empty( $settings ) ) {
			\Modula_Debug_Log::log_failure(
				\Modula_Debug_Log::CHANNEL_SHORTCODE_BOOTSTRAP,
				'gallery settings unavailable',
				array(
					'gallery_id' => $gallery_id,
					'error_code' => 'settings_unavailable',
				)
			);
			return esc_html__( 'Gallery not found.', 'modula-best-grid-gallery' );
		}
		$pre_output = $this->check_pre_output_filter( $settings['flat'], $gallery );
		if ( false !== $pre_output ) {
			return $pre_output;
		}

		$shuffle_seed = null;
		$images       = $this->get_gallery_images( $gallery_id, $settings['flat'], 'public', $shuffle_seed );
		if ( empty( $images ) ) {
			\Modula_Debug_Log::log_failure(
				\Modula_Debug_Log::CHANNEL_SHORTCODE_BOOTSTRAP,
				'gallery has no images',
				array(
					'gallery_id' => $gallery_id,
					'error_code' => 'empty_catalog',
				)
			);
			return esc_html__( 'Gallery not found.', 'modula-best-grid-gallery' );
		}

		if ( ! \Modula\V2\Modern_Gallery::visitor_renderer_assets_available() ) {
			\Modula_Debug_Log::log_failure(
				\Modula_Debug_Log::CHANNEL_SHORTCODE_BOOTSTRAP,
				'modern visitor renderer assets missing',
				array(
					'gallery_id' => $gallery_id,
					'error_code' => 'renderer_assets_missing',
				)
			);
			return \Modula\V2\Modern_Gallery::missing_visitor_renderer_html();
		}

		$this->enqueue_assets( $settings['flat'], $images );
		$this->enqueue_content_block_google_fonts_for_images( $images );
		\Modula_Frontend_Adapter::prime_embedded_content_block_assets( $images );

		$gallery_data    = $this->build_gallery_data( $gallery_id, $settings, $images, 'public', $shuffle_seed, $given_atts );
		$images_for_html = $images;
		if ( ! empty( $gallery_data['metadata']['catalogPaged'] ) && is_array( $images ) ) {
			// Pro sent the first page: the markup holds as many images as the payload.
			$images_for_html = array_slice( array_values( $images ), 0, count( $gallery_data['items'] ) );
		}

		return $this->render_output( $gallery_id, $settings, $gallery_data, $images_for_html );
	}

	/**
	 * Shortcode attributes with their defaults. Others, such as Pro's
	 * `default_active_filter`, reach the catalog step as the embed gave them
	 * (`shortcodeAtts`).
	 *
	 * @param array<string, mixed> $atts Shortcode attributes as given.
	 * @return array{id: mixed, align: mixed}
	 */
	private function parse_attributes( array $atts ) {
		return wp_parse_args(
			$atts,
			array(
				'id'    => false,
				'align' => '',
			)
		);
	}

	private function validate_gallery_id( $gallery_id ) {
		if ( ! $gallery_id ) {
			return false;
		}
		return absint( $gallery_id );
	}

	private function get_gallery_post( $gallery_id ) {
		$gallery = get_post( $gallery_id );

		if ( ! $gallery ) {
			return null;
		}

		if ( 'modula-gallery' !== get_post_type( $gallery ) ) {
			$gallery_posts = get_posts(
				array(
					'post_type'      => 'modula-gallery',
					'post_status'    => 'publish',
					'meta_query'     => array(
						array(
							'key'     => 'modula-id',
							'value'   => $gallery_id,
							'compare' => '=',
						),
					),
					'fields'         => 'ids',
					'posts_per_page' => 1,
				)
			);

			if ( empty( $gallery_posts ) ) {
				return null;
			}

			$gallery = get_post( $gallery_posts[0] );
		}

		return $gallery;
	}

	/**
	 * Get gallery settings from v2 JSON (modula_settings_v2), with legacy fallback.
	 * Returns a bag: grouped (for frontend JSON), flat (for PHP item processor/filters), type, align, gallery_id.
	 *
	 * @param int    $gallery_id      Gallery ID.
	 * @param string $align           Alignment attribute.
	 * @param bool   $repair_settings Whether reading may repair the stored settings (a write).
	 * @param array  $shortcode_atts  Shortcode attributes as the embed gave them, for the legacy
	 *                                modula_backwards_compatibility_front filter (Pro reads
	 *                                default_active_filter there). Empty outside a shortcode.
	 * @return array{grouped: array, flat: array, type: string, align: string, gallery_id: string}
	 */
	private function get_gallery_settings( $gallery_id, $align, $repair_settings = true, array $shortcode_atts = array() ) {
		$grouped = \Modula\V2\Meta_Sync::get_settings_v2( $gallery_id, $repair_settings );

		/*
		 * Every payload route reads its settings here, so this is where stored values of settings
		 * nobody registered (a moved feature without Pro) are left out, before anything is derived
		 * from them (ADR 0062, part 1).
		 */
		if ( \Modula\V2\Meta_Sync::settings_v2_is_usable( $grouped ) ) {
			$grouped = \Modula\V2\Settings\Registry::registered_only( $grouped );
			\Modula\V2\Settings\Adapter::enrich_video_media_urls( $grouped );
			$flat = \Modula\V2\Settings\Adapter::to_flat( $grouped );
			$flat = $this->normalize_flat( $flat, $gallery_id, $align );
			$type = $flat['type'] ?? 'creative-gallery';
			return array(
				'grouped'    => $grouped,
				'flat'       => $flat,
				'type'       => $type,
				'align'      => $align,
				'gallery_id' => $flat['gallery_id'],
			);
		}

		// Classic meta is reduced as flat settings: the flat copy is not rebuilt from the grouped one, which would lose unmapped keys.
		$raw     = apply_filters(
			'modula_backwards_compatibility_front',
			get_post_meta( $gallery_id, 'modula-settings', true ),
			$shortcode_atts
		);
		$flat    = \Modula\V2\Settings\Registry::registered_only_flat( $this->normalize_flat( is_array( $raw ) ? $raw : array(), $gallery_id, $align ) );
		$grouped = \Modula\V2\Settings\Registry::registered_only( \Modula\V2\Settings\Adapter::to_grouped( $flat, array( 'legacy_import' => true ) ) );

		return array(
			'grouped'    => $grouped,
			'flat'       => $flat,
			'type'       => $flat['type'] ?? 'creative-gallery',
			'align'      => $align,
			'gallery_id' => $flat['gallery_id'],
		);
	}

	/**
	 * Normalize flat array: merge defaults, add gallery_id, type, align.
	 *
	 * @param array  $flat       Flat settings.
	 * @param int    $gallery_id Gallery ID.
	 * @param string $align      Alignment.
	 * @return array
	 */
	private function normalize_flat( array $flat, $gallery_id, $align ) {
		$defaults = \Modula_CPT_Fields_Helper::get_defaults();

		if ( isset( $flat['type'] ) && 'grid' === $flat['type'] && empty( $flat['grid_type'] ) ) {
			unset( $flat['grid_type'] );
		}

		$flat = wp_parse_args( $flat, $defaults );

		$flat['gallery_id'] = 'modula-' . $gallery_id;
		$flat['type']       = $flat['type'] ?? 'creative-gallery';
		$flat['align']      = $align;

		return $flat;
	}

	private function check_pre_output_filter( $settings, $gallery ) {
		$pre_gallery_html = apply_filters( 'modula_pre_output_filter_check', false, $settings, $gallery );

		if ( false !== $pre_gallery_html ) {
			return Pre_Output_Html::sanitize( apply_filters( 'modula_pre_output_filter', '', $settings, $gallery ) );
		}

		return false;
	}

	/**
	 * Get gallery images from v2 JSON (modula_images_v2), with legacy fallback.
	 *
	 * @param int    $gallery_id Gallery ID.
	 * @param array  $settings   Gallery settings.
	 * @param string   $context      `public` (default) or `settings_editor` — editor preview keeps modula-images order (no shuffle).
	 * @param int|null $shuffle_seed When shuffle is on, optional seed for a stable order within one page load (REST pagination). Generated when null.
	 * @return array Gallery images.
	 */
	public function get_gallery_images( $gallery_id, $settings, $context = 'public', &$shuffle_seed = null ) {
		$images = \Modula\V2\Meta_Sync::get_images_v2( $gallery_id );

		if ( empty( $images ) || ! is_array( $images ) ) {
			$images = \Modula\V2\Meta_Sync::get_gallery_images_with_embedded_fallback( $gallery_id );
		} else {
			$images = \Modula\V2\Meta_Sync::ensure_embedded_rows_in_gallery_images_list( $gallery_id, $images );
		}

		$images = Gallery_Pipeline::item_rows( $images, $gallery_id, array( 'reader' => 'shortcode' ) );

		if ( empty( $images ) ) {
			return array();
		}

		$images = apply_filters( 'modula_gallery_before_shuffle_images', $images, $settings );

		$type              = $settings['type'] ?? 'creative-gallery';
		$shuffle_permitted = apply_filters(
			'modula_shuffle_grid_types',
			array( 'creative-gallery', 'grid', 'justified-grid', 'parallax-masonry', 'uniform-grid', 'fit-grid', 'polaroid' ),
			$settings
		);

		$shuffle_on     = ! empty( $settings['shuffle'] ) && ( true === $settings['shuffle'] || '1' === $settings['shuffle'] || 1 === $settings['shuffle'] );
		$editor_preview = is_string( $context ) && 'settings_editor' === $context;
		$has_embedded   = $this->list_contains_embedded_items( $images );
		if ( $shuffle_on && in_array( $type, $shuffle_permitted, true ) && ! $editor_preview && ! $has_embedded ) {
			if ( null === $shuffle_seed || (int) $shuffle_seed <= 0 ) {
				$shuffle_seed = random_int( 1, 2147483647 );
			}
			$images = $this->shuffle_gallery_images( $images, (int) $shuffle_seed );
		}

		$images = $this->apply_image_reports( $images );

		return apply_filters( 'modula_gallery_images', $images, $settings );
	}

	private function apply_image_reports( $images ) {
		if ( empty( $images ) ) {
			return $images;
		}

		$image_ids = array();
		foreach ( $images as $im ) {
			if ( ! is_array( $im ) || \Modula\V2\Images\Adapter::is_embedded_gallery_item( $im ) ) {
				continue;
			}
			if ( ! isset( $im['id'] ) ) {
				continue;
			}
			$iid = absint( $im['id'] );
			if ( $iid > 0 ) {
				$image_ids[] = $iid;
			}
		}
		$image_ids = array_values( array_unique( $image_ids ) );
		if ( empty( $image_ids ) ) {
			return $images;
		}

		$alt_texts = $this->get_image_alt_texts( $image_ids );
		$post_data = $this->get_image_post_data( $image_ids );

		foreach ( $images as &$image ) {
			if ( ! isset( $image['id'] ) ) {
				continue;
			}

			$image_id = absint( $image['id'] );

			if ( isset( $alt_texts[ $image_id ] ) ) {
				$image['alt'] = $alt_texts[ $image_id ];
			}

			if ( isset( $post_data[ $image_id ] ) ) {
				$post           = $post_data[ $image_id ];
				$image['title'] = $post->post_title;
				// The caption is the Media Library Caption, as REST patch / rest_build_single_image_row() write it.
				$row_caption          = isset( $image['description'] ) ? $image['description'] : '';
				$caption              = modula_resolve_gallery_item_caption( $post->post_excerpt, $row_caption );
				$image['description'] = $caption;
				$image['caption']     = $caption;
			}
		}

		return $images;
	}

	private function get_image_alt_texts( $image_ids ) {
		global $wpdb;

		if ( empty( $image_ids ) ) {
			return array();
		}

		$placeholders = implode( ',', array_fill( 0, count( $image_ids ), '%d' ) );

		// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$results = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT post_id, meta_value 
				FROM {$wpdb->postmeta} 
				WHERE post_id IN ({$placeholders}) 
				AND meta_key = '_wp_attachment_image_alt'",
				$image_ids
			),
			OBJECT_K
		);
		// phpcs:enable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.PreparedSQL.InterpolatedNotPrepared

		$alt_texts = array();
		foreach ( $results as $post_id => $row ) {
			$alt_texts[ absint( $post_id ) ] = $row->meta_value;
		}

		return $alt_texts;
	}

	private function get_image_post_data( $image_ids ) {
		global $wpdb;

		if ( empty( $image_ids ) ) {
			return array();
		}

		$placeholders = implode( ',', array_fill( 0, count( $image_ids ), '%d' ) );

		// phpcs:disable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$results = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT ID, post_title, post_excerpt
				FROM {$wpdb->posts}
				WHERE ID IN ({$placeholders})",
				$image_ids
			),
			OBJECT_K
		);
		// phpcs:enable WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.PreparedSQL.InterpolatedNotPrepared

		$post_data = array();
		foreach ( $results as $post_id => $post ) {
			$post_data[ absint( $post_id ) ] = $post;
		}

		return $post_data;
	}

	/**
	 * @param array<string, mixed>             $settings Gallery flat settings.
	 * @param array<int, array<string, mixed>> $images   Gallery rows (for Pro extension scripts).
	 */
	private function enqueue_assets( $settings, $images = array() ) {
		\Modula\V2\Modern_Gallery::enqueue_visitor_renderer_assets(
			is_array( $settings ) ? $settings : array(),
			is_array( $images ) ? $images : array()
		);
	}

	/**
	 * Enqueue self-hosted web fonts for content_block rows that use `gf-*` presets.
	 *
	 * @param array<int, mixed> $images Gallery rows (attachments + embedded).
	 */
	private function enqueue_content_block_google_fonts_for_images( $images ) {
		if ( ! is_array( $images ) ) {
			return;
		}
		$presets = array();
		foreach ( $images as $row ) {
			if ( ! is_array( $row ) || ! \Modula\V2\Images\Adapter::is_embedded_gallery_item( $row ) ) {
				continue;
			}
			if ( \Modula\V2\Images\Adapter::ITEM_KIND_CONTENT_BLOCK !== \Modula\V2\Images\Adapter::get_item_kind( $row ) ) {
				continue;
			}
			$fp = isset( $row['blockFontPreset'] ) ? sanitize_key( (string) $row['blockFontPreset'] ) : '';
			if ( '' !== $fp && 0 === strpos( $fp, 'gf-' ) ) {
				$presets[] = $fp;
			}
		}
		\Modula_Frontend_Adapter::enqueue_content_block_font_stylesheets_for_presets( $presets );
	}

	/**
	 * The page payload every route embeds or returns (shortcode, block, REST
	 * bootstrap, editor preview).
	 *
	 * @param int                  $gallery_id     Gallery post ID.
	 * @param array                $settings       Settings bag from get_gallery_settings().
	 * @param array<int, mixed>    $images         The gallery's rows, in display order.
	 * @param string               $context        `public` or `settings_editor`.
	 * @param int|null             $shuffle_seed   Shuffle seed of this render, if any.
	 * @param array<string, mixed> $shortcode_atts The embed's attributes as given (Pro's filters read
	 *                                             `default_active_filter`); empty outside a shortcode.
	 * @return array<string, mixed>
	 */
	private function build_gallery_data( $gallery_id, $settings, $images, $context = 'public', $shuffle_seed = null, array $shortcode_atts = array() ) {
		$context        = is_string( $context ) ? $context : 'public';
		$editor_preview = ( 'settings_editor' === $context );

		$flat    = $settings['flat'];
		$grouped = $settings['grouped'];
		// By capability alone: the editor preview context is the caller's word, not a permission.
		// The settings nobody registered are already out (get_gallery_settings()); this is the credential rule.
		if ( ! current_user_can( 'edit_post', $gallery_id ) ) {
			$grouped = \Modula\V2\Rest\Settings_Controller::redact_settings_for_public( $grouped );
		}
		$type         = $settings['type'];
		$all_rows     = is_array( $images ) ? array_values( $images ) : array();
		$skips_chrome = \Modula\V2\Modern_Gallery::is_type_without_filter_pagination_chrome( (string) $type );

		/*
		 * The catalog step Pro's filters and pagination hook into (Gallery_Pipeline, ADR 0062
		 * part 4): the whole catalog, so a filter narrows the gallery and counts its tags over
		 * every image, and pagination slices the first page. Both are Pro's (paid-code-to-pro
		 * 36, 37): without Pro no filter bar shows and every image is sent and shown.
		 */
		$catalog = Gallery_Pipeline::catalog(
			$all_rows,
			array(
				'galleryId'     => absint( $gallery_id ),
				'settings'      => $grouped,
				'activeFilters' => array(),
				'page'          => 1,
				'context'       => $context,
				'shortcodeAtts' => $shortcode_atts,
			)
		);

		$row_count      = count( $catalog['rows'] );
		$filtering_cfg  = self::catalog_payload_part( $catalog, 'filtering', self::no_filtering() );
		$pagination_cfg = self::catalog_payload_part( $catalog, 'pagination', self::no_pagination( $row_count ) );
		// The type and editor rules below decide the filter bar and the pages after the hook.
		unset( $catalog['payload']['filtering'], $catalog['payload']['pagination'] );

		if ( $editor_preview ) {
			$filtering_cfg['activeFilters'] = array();
		}

		if ( $editor_preview || $skips_chrome ) {
			$pagination_cfg = self::no_pagination( $row_count );
			unset( $catalog['payload']['catalogApi'] );
		}

		if ( ! $editor_preview && $skips_chrome ) {
			$filtering_cfg = self::no_filtering();
		}

		$items = $this->build_converted_items_list( $gallery_id, $flat, $catalog['rows'], $images, $context );

		$metadata = array(
			'galleryId'              => $gallery_id,
			'galleryTitle'           => $this->resolve_bootstrap_gallery_title( $gallery_id ),
			'hoverCustomCursorUrl'   => $this->resolve_hover_custom_cursor_url( $flat, $grouped ),
			'outputSchema'           => \Modula\V2\Modern_Gallery::OUTPUT_SCHEMA_VERSION,
			// Pro's pagination answers a later-pages route when it sent only the first page.
			'catalogPaged'           => isset( $catalog['payload']['catalogApi'] ),
			'imageSizeDimensions'    => \Modula_Helper::get_image_sizes( false ),
			'fallbackToDefaultTypes' => \Modula\V2\Modern_Gallery::fallback_to_default_types(),
			'hoverPresets'           => $this->registered_hover_runtime( $grouped, $editor_preview ),
			'blockAlign'             => is_string( $settings['align'] ?? null ) ? (string) $settings['align'] : '',
		);
		if ( ! $editor_preview && null !== $shuffle_seed && (int) $shuffle_seed > 0 ) {
			$metadata['shuffleSeed'] = (int) $shuffle_seed;
		}
		if ( ! $editor_preview ) {
			$edit_gallery_url = modula_visitor_edit_gallery_url( absint( $gallery_id ) );
			if ( '' !== $edit_gallery_url ) {
				$metadata['editGalleryUrl'] = $edit_gallery_url;
			}
		}

		$gallery_data = array(
			'settings'       => $grouped,
			'legacyJsConfig' => $this->build_legacy_js_config( $flat, $type ),
			'items'          => $items,
			'metadata'       => array_merge(
				$metadata,
				$this->build_licensing_metadata( $flat )
			),
			'pagination'     => $pagination_cfg,
			'filtering'      => $filtering_cfg,
			// Visitor runtime modules the gallery needs; Pro adds their ids below.
			'modules'        => array(),
		);

		if ( ! $editor_preview ) {
			$gallery_data['shareButtons'] = \Modula_Helper::render_lightbox_share_template();
		}

		$gallery_data = array_merge( $gallery_data, $catalog['payload'] );

		/*
		 * The 4th argument (since paid-code-to-pro 23): `public` or `settings_editor`, so a
		 * Pro module can be listed for every editor preview. Callbacks taking 3 ignore it.
		 */
		$gallery_data            = apply_filters( 'modula_modern_shortcode_data', $gallery_data, $flat, $gallery_id, $context );
		$gallery_data['modules'] = Gallery_Pipeline::module_ids( $gallery_data['modules'] ?? array() );

		if ( ! $editor_preview ) {
			return $gallery_data;
		}

		return $this->apply_editor_preview_bootstrap( $gallery_data, $gallery_id, $type );
	}

	/**
	 * Settings-editor bootstrap: canonical row indexes + disable public chrome.
	 *
	 * @param array<string, mixed> $gallery_data Bootstrap payload.
	 * @param int                  $gallery_id   Gallery post ID.
	 * @param string               $type         Gallery type slug.
	 * @return array<string, mixed>
	 */
	private function apply_editor_preview_bootstrap( array $gallery_data, $gallery_id, $type ) {
		/*
		 * Bootstrap order may differ from modula-images (e.g. shuffle on load). REST
		 * replace/remove/patch use raw modula-images indices — expose canonical row index per item.
		 */
		$canonical_rows = $this->get_canonical_modula_rows( $gallery_id );
		$gallery_data   = $this->attach_canonical_modula_row_indexes( $gallery_data, $canonical_rows );

		// "Move to Caption" notice: images whose caption is still only in the Media Library Description.
		$gallery_data['metadata'] = array_merge(
			$gallery_data['metadata'],
			\Modula\V2\Legacy_Caption_Move::editor_metadata( $gallery_id, $canonical_rows )
		);

		$item_count = isset( $gallery_data['items'] ) && is_array( $gallery_data['items'] )
			? count( $gallery_data['items'] )
			: 0;

		$gallery_data['metadata']['catalogPaged']   = false;
		$gallery_data['metadata']['displayContext'] = 'settings-editor-preview';
		/*
		 * Story: never rely on the carousel in the settings-editor preview bootstrap.
		 * Carousel init reparents DOM and breaks React-controlled admin toolbars; the app
		 * renders a static slide stack instead (see StoryLayout staticStoryLayout branch).
		 */
		if ( 'story' === $type ) {
			$gallery_data['metadata']['staticStoryLayout'] = true;
		}

		$sorting_meta                               = get_post_meta( $gallery_id, 'modulaSorting', true );
		$gallery_data['metadata']['gallerySorting'] = is_string( $sorting_meta ) && '' !== $sorting_meta
			? $sorting_meta
			: 'manual';
		$gallery_data['pagination']['enabled']      = false;
		$gallery_data['pagination']['type']         = 'client';
		$gallery_data['pagination']['mode']         = 'page';
		$gallery_data['pagination']['currentPage']  = 1;
		$gallery_data['pagination']['totalPages']   = 1;
		$gallery_data['pagination']['totalItems']   = $item_count;
		$gallery_data['filtering']['enabled']       = false;
		$gallery_data['filtering']['type']          = 'client';
		$gallery_data['filtering']['activeFilters'] = array();

		unset( $gallery_data['catalogApi'] );

		return $gallery_data;
	}

	/**
	 * The gallery's `modula-images` rows as its readers see them (Gallery_Pipeline::item_rows()).
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return array<int, mixed>
	 */
	private function get_canonical_modula_rows( $gallery_id ) {
		return Gallery_Pipeline::item_rows( get_post_meta( $gallery_id, 'modula-images', true ), $gallery_id, array( 'reader' => 'canonical' ) );
	}

	/**
	 * Map each image item to its index in raw `modula-images` meta.
	 *
	 * @param array<string, mixed> $gallery_data   Bootstrap payload.
	 * @param array<int, mixed>    $canonical_rows The gallery's raw `modula-images` rows.
	 * @return array<string, mixed>
	 */
	private function attach_canonical_modula_row_indexes( array $gallery_data, array $canonical_rows ) {
		if ( ! isset( $gallery_data['items'] ) || ! is_array( $gallery_data['items'] ) ) {
			return $gallery_data;
		}

		if ( count( $canonical_rows ) < 1 ) {
			return $gallery_data;
		}

		$row_index_by_id = array();
		foreach ( $canonical_rows as $idx => $row ) {
			if ( ! is_array( $row ) || ! isset( $row['id'] ) ) {
				continue;
			}
			$row_index_by_id[ (string) $row['id'] ] = (int) $idx;
		}

		foreach ( $gallery_data['items'] as &$item ) {
			if ( ! is_array( $item ) ) {
				continue;
			}
			if ( ! empty( $item['itemKind'] ) && \Modula\V2\Images\Adapter::ITEM_KIND_IMAGE !== $item['itemKind'] ) {
				continue;
			}

			$id = isset( $item['id'] ) ? (string) $item['id'] : '';
			// Attachment ids and video template ids (`video_template_N`) both live in modula-images.
			if ( '' === $id || ! isset( $row_index_by_id[ $id ] ) ) {
				continue;
			}

			$item['modulaRowIndex'] = $row_index_by_id[ $id ];
		}
		unset( $item );

		return $gallery_data;
	}

	/**
	 * Legacy JS config blob for Pro extensions still hooked on modula_gallery_settings.
	 * React merges non-overlapping keys via settingsToConfig legacyJsConfig fallback.
	 *
	 * @param array  $flat Flat gallery settings.
	 * @param string $type Gallery type slug.
	 * @return array<string, mixed>
	 */
	private function build_legacy_js_config( array $flat, $type ) {
		$inview_permitted = apply_filters(
			'modula_loading_inview_grids',
			array( 'custom-grid', 'creative-gallery', 'grid', 'polaroid' ),
			$flat
		);
		$in_view          = false;
		if ( ! empty( $flat['inView'] ) && in_array( $type, $inview_permitted, true ) ) {
			$in_view = true;
		}

		if ( ! class_exists( 'Modula_Shortcode' ) ) {
			return array();
		}

		return \Modula_Shortcode::get_jsconfig( $flat, $type, $in_view );
	}

	/**
	 * Build bootstrap item objects for a slice of raw rows (server catalog REST).
	 *
	 * @param int                                $gallery_id   Gallery post ID.
	 * @param array                              $flat         Flat settings.
	 * @param array<int, array<string, mixed>>   $rows_slice   Rows for this page.
	 * @param array<int, array<string, mixed>>   $full_context Full row list (for processor context).
	 * @return array<int, mixed>
	 */
	public function build_bootstrap_items_batch( $gallery_id, array $flat, array $rows_slice, array $full_context ) {
		return $this->build_converted_items_list( $gallery_id, $flat, $rows_slice, $full_context, 'public' );
	}

	/**
	 * Editor items for rows that are not stored yet (an image being added or
	 * replacing another), shaped as the editor bootstrap shows stored rows.
	 * Reads the stored settings without repairing them, so it writes nothing.
	 *
	 * @param int                              $gallery_id Gallery post ID.
	 * @param array<int, array<string, mixed>> $rows       Gallery rows, in order.
	 * @param string                           $type       The editor's working layout type; '' keeps the stored one.
	 * @return array<int, array<string, mixed>|null> One item per row, same keys. An attachment row the editor
	 *         cannot show is the row flagged `unavailable`; any other such row is null.
	 */
	public function build_settings_editor_items( $gallery_id, array $rows, $type = '' ) {
		$settings = $this->get_gallery_settings( $gallery_id, '', false );
		$flat     = $settings['flat'];
		if ( is_string( $type ) && '' !== $type ) {
			$flat['type'] = $type;
		}
		$rows = $this->apply_image_reports( $rows );

		$items = array();
		foreach ( $rows as $index => $row ) {
			// One row at a time: the converter drops rows it cannot show (other than attachment rows), which would shift the list.
			$converted       = $this->build_converted_items_list( $gallery_id, $flat, array( $row ), $rows, 'settings_editor' );
			$items[ $index ] = isset( $converted[0] ) && is_array( $converted[0] ) ? $converted[0] : null;
		}
		return $items;
	}

	/**
	 * @param array<int, array<string, mixed>> $rows_to_convert Rows to turn into frontend items.
	 * @param array<int, array<string, mixed>> $full_images      Full gallery rows for filters/hooks context.
	 * @param string                             $context          `public` or `settings_editor`.
	 * @return array<int, mixed>
	 */
	private function build_converted_items_list( $gallery_id, array $flat, array $rows_to_convert, array $full_images, $context = 'public' ) {
		$flat                           = \Modula\V2\Motion\Motion_Settings::with_played_hover_builder( $flat );
		$flat['modula_display_context'] = $context;
		$skip_image_guardian            = is_string( $context ) && 'settings_editor' === $context;
		$items                          = array();

		if ( $skip_image_guardian ) {
			add_filter( 'modula_apply_image_guardian_item_data', '__return_false' );
		}

		foreach ( $rows_to_convert as $image ) {
			// Visitor items leave out item fields nobody registered; the editor keeps them, as it saves its rows back.
			if ( is_array( $image ) && 'public' === $context ) {
				$image = \Modula\V2\Settings\Registry::registered_item( $image );
			}
			if ( is_array( $image ) && \Modula\V2\Images\Adapter::is_embedded_gallery_item( $image ) ) {
				$embedded = \Modula_Frontend_Adapter::convert_embedded_gallery_item_for_json( $image, $flat, $context );
				if ( empty( $embedded ) || ! is_array( $embedded ) ) {
					continue;
				}
				$items[] = $embedded;
				if ( isset( $image['freeformId'] ) ) {
					$items[ count( $items ) - 1 ]['freeformId'] = $image['freeformId'];
				}
				continue;
			}

			$converted_item = $this->convert_image_row( $gallery_id, $flat, $image, $full_images, $context );
			if ( null === $converted_item && 'settings_editor' === $context ) {
				// The editor keeps a row it cannot show, so a save does not erase it.
				$converted_item = $this->unavailable_editor_item( $image );
			}
			if ( null === $converted_item ) {
				continue;
			}

			$items[] = $converted_item;
		}

		if ( $skip_image_guardian ) {
			remove_filter( 'modula_apply_image_guardian_item_data', '__return_false' );
			$items = $this->apply_settings_editor_media_cache_bust( $items, $flat );
			$items = $this->add_on_storage_flags( $items );
		}

		return $this->with_full_image_size( $items, $flat, $context );
	}

	/**
	 * One image row as a frontend item, through the item filters and processor.
	 *
	 * @param int                              $gallery_id  Gallery post ID.
	 * @param array<string, mixed>             $flat        Flat settings with the display context.
	 * @param mixed                            $image       Stored row.
	 * @param array<int, array<string, mixed>> $full_images Full gallery rows for filters/hooks context.
	 * @param string                           $context     `public` or `settings_editor`.
	 * @return array<string, mixed>|null Null when the row cannot be shown (no attachment, no file URL).
	 */
	private function convert_image_row( $gallery_id, array $flat, $image, array $full_images, $context ) {
		if ( ! $this->is_valid_image( $image ) ) {
			return null;
		}

		$image     = apply_filters( 'modula_shortcode_image_data', $image, $flat );
		$item_data = $this->item_processor->process( $image, $flat, $gallery_id, $full_images );
		$item_data = apply_filters( 'modula_shortcode_item_data', $item_data, $image, $flat, $full_images );

		if ( 'public' === $context && is_array( $item_data ) ) {
			/**
			 * V2 bootstrap: same licensing ld+json hook surface as legacy per-item render.
			 *
			 * @hook modula_v2_shortcode_after_item
			 */
			do_action( 'modula_v2_shortcode_after_item', $flat, $item_data );
		}

		$converted_item = \Modula_Frontend_Adapter::convert_item_from_item_data( $item_data, $image, $flat, $full_images );
		if ( ! $converted_item ) {
			return null;
		}

		if ( isset( $image['freeformId'] ) ) {
			$converted_item['freeformId'] = $image['freeformId'];
		}
		return $converted_item;
	}

	/**
	 * The settings editor's item for an attachment row it cannot show (the
	 * attachment was deleted, is no image any more, or has no file URL): the
	 * stored row as it is, flagged `unavailable` (bootstrap-only, stripped
	 * before persistence), so the editor shows it as unavailable and a save
	 * stores the row unchanged. Visitor items leave such a row out.
	 *
	 * @param mixed $image Stored row.
	 * @return array<string, mixed>|null Null for a row without an attachment id (a video row, a malformed row).
	 */
	private function unavailable_editor_item( $image ) {
		$is_attachment_row = is_array( $image )
			&& isset( $image['id'] )
			&& is_numeric( $image['id'] )
			&& absint( $image['id'] ) > 0
			&& ! \Modula\V2\Images\Adapter::is_video_template_row( $image );
		if ( ! $is_attachment_row ) {
			return null;
		}

		$image['unavailable'] = true;
		return $image;
	}

	/**
	 * Flag the settings editor's items whose attachment file is on storage
	 * (`onStorage`, bootstrap-only, stripped before persistence). The editor
	 * notes what such images do not get (Modula crops, download, URL
	 * protection, EXIF); only flagged items carry the key.
	 *
	 * @param array<int, mixed> $items Bootstrap items.
	 * @return array<int, mixed>
	 */
	private function add_on_storage_flags( array $items ) {
		if ( ! class_exists( 'Modula_Storage_Image', false ) ) {
			return $items;
		}

		foreach ( $items as $index => $item ) {
			$attachment_id = is_array( $item ) && empty( $item['unavailable'] ) && isset( $item['id'] ) && is_numeric( $item['id'] ) ? absint( $item['id'] ) : 0;
			if ( $attachment_id > 0 && \Modula_Storage_Image::is_on_storage( $attachment_id ) ) {
				$items[ $index ]['onStorage'] = true;
			}
		}

		return $items;
	}

	/**
	 * Give the items that need it their attachment's Full size (`fullImageSize`).
	 *
	 * An item carries the file the saved settings serve. Settings-editor preview:
	 * the canvas sizes a slider slide from the Image file size being edited.
	 * Bento (visitor too): a tile's shape follows the photo's proportions, and the
	 * served file may be cropped to the grid image size. Both need the size every
	 * WordPress derivative comes from. Stripped before persistence
	 * (Adapter::strip_bootstrap_only_row_keys()).
	 *
	 * @param array<int, mixed>    $items   Bootstrap items.
	 * @param array<string, mixed> $flat    Flat gallery settings.
	 * @param string               $context `public` or `settings_editor`.
	 * @return array<int, mixed>
	 */
	private function with_full_image_size( array $items, array $flat, $context ) {
		$needs_full_size = 'settings_editor' === $context || 'bento' === ( $flat['type'] ?? '' );
		return $needs_full_size ? $this->add_full_image_size( $items ) : $items;
	}

	/**
	 * Set `fullImageSize` from attachment metadata on every item that has an attachment.
	 *
	 * @param array<int, mixed> $items Bootstrap items.
	 * @return array<int, mixed>
	 */
	private function add_full_image_size( array $items ) {
		foreach ( $items as $index => $item ) {
			$attachment_id = is_array( $item ) && isset( $item['id'] ) ? absint( $item['id'] ) : 0;
			if ( $attachment_id < 1 ) {
				continue;
			}
			$meta   = wp_get_attachment_metadata( $attachment_id );
			$width  = is_array( $meta ) && isset( $meta['width'] ) ? absint( $meta['width'] ) : 0;
			$height = is_array( $meta ) && isset( $meta['height'] ) ? absint( $meta['height'] ) : 0;
			if ( $width < 1 || $height < 1 ) {
				continue;
			}
			$items[ $index ]['fullImageSize'] = array(
				'width'  => $width,
				'height' => $height,
			);
		}

		return $items;
	}

	/**
	 * Append a cache-busting query arg to preview media URLs.
	 *
	 * Settings-editor preview reuses the same attachment path after watermark
	 * apply/remove; browsers keep serving the previous bytes without a new query.
	 *
	 * @param array<int, mixed>    $items Bootstrap items.
	 * @param array<string, mixed> $flat  Flat gallery settings.
	 * @return array<int, mixed>
	 */
	private function apply_settings_editor_media_cache_bust( array $items, array $flat ) {
		$options_token = $this->build_settings_editor_watermark_cache_token( $flat );

		foreach ( $items as $index => $item ) {
			if ( ! is_array( $item ) ) {
				continue;
			}

			$attachment_id = isset( $item['id'] ) ? absint( $item['id'] ) : 0;
			$file_token    = '';
			if ( $attachment_id > 0 ) {
				$path = get_attached_file( $attachment_id );
				if ( is_string( $path ) && '' !== $path && file_exists( $path ) ) {
					$file_token = (string) filemtime( $path );
				}
				$modified = get_post_modified_time( 'U', true, $attachment_id );
				if ( $modified ) {
					$file_token = '' !== $file_token ? $file_token . '.' . (string) $modified : (string) $modified;
				}
			}

			$bust = trim( $file_token . '-' . $options_token, '-' );
			if ( '' !== $bust ) {
				$item = $this->append_cache_bust_to_bootstrap_item( $item, $bust );
			}

			if ( $attachment_id > 0 ) {
				$item['watermarkApplied'] = (bool) get_post_meta( $attachment_id, 'modula_watermark_applied', true );
				$source_size              = $this->get_watermark_source_size( $attachment_id );
				if ( null !== $source_size ) {
					$item['watermarkSourceSize'] = $source_size;
				}
			}

			$items[ $index ] = $item;
		}

		return $items;
	}

	/**
	 * Size of the file Pro burns a watermark into (`wp_get_original_image_path()`).
	 *
	 * The canvas preview places the mark in this frame, then maps it onto the
	 * served size, as WordPress derives every size from the burned original.
	 * The metadata holds the original's size unless WordPress scaled a big
	 * upload (`original_image`); only then is the original's header read. An
	 * original that is not on this server (offloaded media) cannot be read: the
	 * scaled full size stands in, as it has the same proportions.
	 *
	 * @param int $attachment_id Attachment ID.
	 * @return array{width: int, height: int}|null Null when the size is unknown.
	 */
	private function get_watermark_source_size( $attachment_id ) {
		$meta = wp_get_attachment_metadata( $attachment_id );
		if ( ! is_array( $meta ) ) {
			return null;
		}

		$width  = isset( $meta['width'] ) ? absint( $meta['width'] ) : 0;
		$height = isset( $meta['height'] ) ? absint( $meta['height'] ) : 0;
		if ( ! empty( $meta['original_image'] ) ) {
			$original = wp_get_original_image_path( $attachment_id );
			$size     = is_string( $original ) && file_exists( $original ) ? wp_getimagesize( $original ) : false;
			$width    = is_array( $size ) ? absint( $size[0] ) : $width;
			$height   = is_array( $size ) ? absint( $size[1] ) : $height;
		}

		if ( $width <= 0 || $height <= 0 ) {
			return null;
		}

		return array(
			'width'  => $width,
			'height' => $height,
		);
	}

	/**
	 * Stable token from watermark placement/size settings (editor preview only).
	 *
	 * @param array<string, mixed> $flat Flat gallery settings.
	 * @return string
	 */
	private function build_settings_editor_watermark_cache_token( array $flat ) {
		$payload = array(
			isset( $flat['watermark_position'] ) ? (string) $flat['watermark_position'] : '',
			isset( $flat['watermark_margin_share'] ) ? (string) $flat['watermark_margin_share'] : '',
			isset( $flat['watermark_text_size_share'] ) ? (string) $flat['watermark_text_size_share'] : '',
			isset( $flat['watermark_image_dimension_width'] ) ? (string) $flat['watermark_image_dimension_width'] : '',
			isset( $flat['watermark_image_dimension_height'] ) ? (string) $flat['watermark_image_dimension_height'] : '',
			isset( $flat['watermark_image'] ) ? (string) $flat['watermark_image'] : '',
			isset( $flat['enable_watermark'] ) ? (string) $flat['enable_watermark'] : '',
		);

		return substr( md5( wp_json_encode( $payload ) ), 0, 12 );
	}

	/**
	 * @param array<string, mixed> $item Bootstrap item row.
	 * @param string               $bust Cache-bust token.
	 * @return array<string, mixed>
	 */
	private function append_cache_bust_to_bootstrap_item( array $item, $bust ) {
		if ( ! empty( $item['sliderThumbnail'] ) && is_array( $item['sliderThumbnail'] ) ) {
			$item['sliderThumbnail'] = $this->append_cache_bust_to_bootstrap_item( $item['sliderThumbnail'], $bust );
		}
		foreach ( ( $item['sliderThumbnailChoices'] ?? array() ) as $size => $thumbnail ) {
			$item['sliderThumbnailChoices'][ $size ] = $this->append_cache_bust_to_bootstrap_item( $thumbnail, $bust );
		}
		$url_keys = array( 'src', 'url', 'thumbnail', 'image_full' );
		foreach ( $url_keys as $key ) {
			if ( ! empty( $item[ $key ] ) && is_string( $item[ $key ] ) ) {
				$item[ $key ] = $this->append_modula_cache_bust_query_arg( $item[ $key ], $bust );
			}
		}

		if ( ! empty( $item['srcset'] ) && is_string( $item['srcset'] ) ) {
			$item['srcset'] = $this->append_modula_cache_bust_to_srcset( $item['srcset'], $bust );
		}

		foreach ( array( 'imgAttributes', 'img_attributes' ) as $attrs_key ) {
			if ( empty( $item[ $attrs_key ] ) || ! is_array( $item[ $attrs_key ] ) ) {
				continue;
			}
			$attrs = $item[ $attrs_key ];
			foreach ( array( 'src', 'data-src', 'data-full' ) as $attr_key ) {
				if ( ! empty( $attrs[ $attr_key ] ) && is_string( $attrs[ $attr_key ] ) ) {
					$attrs[ $attr_key ] = $this->append_modula_cache_bust_query_arg( $attrs[ $attr_key ], $bust );
				}
			}
			foreach ( array( 'srcset', 'data-srcset' ) as $attr_key ) {
				if ( ! empty( $attrs[ $attr_key ] ) && is_string( $attrs[ $attr_key ] ) ) {
					$attrs[ $attr_key ] = $this->append_modula_cache_bust_to_srcset( $attrs[ $attr_key ], $bust );
				}
			}
			$item[ $attrs_key ] = $attrs;
		}

		return $item;
	}

	/**
	 * @param string $url  Absolute or relative media URL.
	 * @param string $bust Cache-bust token.
	 * @return string
	 */
	private function append_modula_cache_bust_query_arg( $url, $bust ) {
		if ( ! is_string( $url ) || '' === $url ) {
			return $url;
		}

		return add_query_arg( 'modula_wm', (string) $bust, $url );
	}

	/**
	 * @param string $srcset HTML srcset value.
	 * @param string $bust   Cache-bust token.
	 * @return string
	 */
	private function append_modula_cache_bust_to_srcset( $srcset, $bust ) {
		if ( ! is_string( $srcset ) || '' === $srcset ) {
			return $srcset;
		}

		// CDN transformation URLs contain commas; only a descriptor ends a candidate.
		return preg_replace_callback(
			'/(\S+)(\s+\d+(?:\.\d+)?[wx])(?=\s*(?:,|$))/',
			function ( $candidate ) use ( $bust ) {
				return $this->append_modula_cache_bust_query_arg( $candidate[1], $bust ) . $candidate[2];
			},
			$srcset
		);
	}

	/**
	 * Post title for gallery-level heading (React `metadata.galleryTitle`).
	 *
	 * @param int $gallery_id Gallery post ID.
	 * @return string Empty when missing or placeholder draft title.
	 */
	private function resolve_bootstrap_gallery_title( $gallery_id ) {
		$title = get_post_field( 'post_title', $gallery_id );
		$title = is_string( $title ) ? trim( $title ) : '';
		if ( '' === $title ) {
			return '';
		}

		return \Modula\V2\Gallery_Post::is_core_auto_draft_title( $title ) ? '' : $title;
	}

	/**
	 * Attachment URL for custom hover cursor (React dynamic CSS + editor preview).
	 *
	 * @param array<string, mixed> $flat    Flat gallery settings.
	 * @param array<string, mixed> $grouped Grouped v2 settings.
	 * @return string
	 */
	private function resolve_hover_custom_cursor_url( array $flat, array $grouped ) {
		$cursor = '';
		if ( isset( $flat['cursor'] ) ) {
			$cursor = (string) $flat['cursor'];
		} elseif ( isset( $grouped['hover']['cursor'] ) ) {
			$cursor = (string) $grouped['hover']['cursor'];
		}

		if ( 'custom' !== $cursor ) {
			return '';
		}

		$attachment_id = 0;
		if ( isset( $flat['uploadCursor'] ) ) {
			$attachment_id = absint( $flat['uploadCursor'] );
		} elseif ( isset( $grouped['hover']['uploadCursor'] ) ) {
			$attachment_id = absint( $grouped['hover']['uploadCursor'] );
		}

		if ( $attachment_id <= 0 ) {
			return '';
		}

		$image_src = wp_get_attachment_image_src( $attachment_id, 'full' );
		if ( ! is_array( $image_src ) || empty( $image_src[0] ) ) {
			return '';
		}

		return (string) $image_src[0];
	}

	/**
	 * The hover presets Pro registered that the gallery runtime may play, which
	 * its compiled runtime JSON lacks (ticket 38): every one in the editor
	 * preview, where the hover choice changes live; a visitor gallery only the
	 * one it plays (its grouped settings are already reduced, so an
	 * unregistered choice plays `auto`).
	 *
	 * @param array<string, mixed> $grouped        Grouped settings.
	 * @param bool                 $editor_preview Settings editor preview.
	 * @return array<string, array<string, mixed>> Animation_Catalog::registered_hover_runtime().
	 */
	private function registered_hover_runtime( array $grouped, $editor_preview ) {
		if ( $editor_preview ) {
			return \Modula\V2\Motion\Animation_Catalog::registered_hover_runtime();
		}
		$choice = $grouped['motion']['hover'] ?? '';
		$type   = $grouped['general']['type'] ?? '';
		$played = \Modula\V2\Motion\Motion_Settings::resolve( 'hover', is_string( $choice ) ? $choice : '', is_string( $type ) ? $type : '' );
		return \Modula\V2\Motion\Animation_Catalog::registered_hover_runtime( $played );
	}

	/**
	 * Licensing catalog + author/company for the React gallery bootstrap.
	 *
	 * Gallery flat `image_licensing_author` / `image_licensing_company` override
	 * the site-wide Modula image licensing option when non-empty.
	 *
	 * @param array<string, mixed> $flat Flat gallery settings.
	 * @return array<string, mixed>
	 */
	private function build_licensing_metadata( array $flat = array() ) {
		$global = get_option( 'modula_image_licensing_option', false );
		if ( ! is_array( $global ) ) {
			$legacy = get_option( 'modula_image_licensing_option ', false );
			$global = is_array( $legacy ) ? $legacy : array();
		}

		$catalog        = \Modula_Helper::get_image_licenses();
		$public_catalog = array();
		foreach ( $catalog as $key => $entry ) {
			if ( ! is_array( $entry ) ) {
				continue;
			}
			$public_catalog[ (string) $key ] = array(
				'name'    => isset( $entry['name'] ) ? (string) $entry['name'] : '',
				'license' => isset( $entry['license'] ) ? (string) $entry['license'] : '',
				'image'   => isset( $entry['image'] ) ? (string) $entry['image'] : '',
			);
		}

		$global_author   = isset( $global['image_licensing_author'] ) ? (string) $global['image_licensing_author'] : '';
		$global_company  = isset( $global['image_licensing_company'] ) ? (string) $global['image_licensing_company'] : '';
		$gallery_author  = isset( $flat['image_licensing_author'] ) ? trim( (string) $flat['image_licensing_author'] ) : '';
		$gallery_company = isset( $flat['image_licensing_company'] ) ? trim( (string) $flat['image_licensing_company'] ) : '';

		return array(
			'licensingGlobal' => array(
				'author'  => '' !== $gallery_author ? $gallery_author : $global_author,
				'company' => '' !== $gallery_company ? $gallery_company : $global_company,
			),
			'licenseCatalog'  => $public_catalog,
			// The box under the gallery without the extension, as on classic galleries.
			'siteLicense'     => class_exists( 'Modula_Licensing' ) ? \Modula_Licensing::site_license_under_galleries() : '',
		);
	}

	/**
	 * A part of the payload the catalog step answered, over Lite's own: the
	 * keys Pro gives replace Lite's, the rest stay.
	 *
	 * @param array<string, mixed> $catalog  The catalog step's answer.
	 * @param string               $key      `filtering` or `pagination`.
	 * @param array<string, mixed> $fallback Lite's own part.
	 * @return array<string, mixed>
	 */
	private static function catalog_payload_part( array $catalog, $key, array $fallback ) {
		$given = $catalog['payload'][ $key ] ?? null;
		return is_array( $given ) ? array_merge( $fallback, $given ) : $fallback;
	}

	/**
	 * The payload's `pagination` when the gallery is not paged: one page of
	 * every row. Lite's own, and what Pro's answer at the catalog step is
	 * completed with (paid-code-to-pro 37); the visitor store reads its shape.
	 *
	 * @param int $row_count The rows the payload carries.
	 * @return array{enabled: bool, mode: string, type: string, perPage: int, currentPage: int, totalItems: int, totalPages: int}
	 */
	private static function no_pagination( $row_count ) {
		return array(
			'enabled'     => false,
			'mode'        => 'page',
			'type'        => 'client',
			'perPage'     => max( 1, (int) $row_count ),
			'currentPage' => 1,
			'totalItems'  => (int) $row_count,
			'totalPages'  => 1,
		);
	}

	/**
	 * The payload's `filtering` when no filter bar shows: Lite's own, and what
	 * Pro's answer at the catalog step is completed with (paid-code-to-pro 36).
	 *
	 * @return array{enabled: bool, type: string, activeFilters: array, availableFilters: array, usageCounts: array, filterableImageCount: int}
	 */
	private static function no_filtering() {
		return array(
			'enabled'              => false,
			'type'                 => 'client',
			'activeFilters'        => array(),
			'availableFilters'     => array(),
			'usageCounts'          => array(),
			'filterableImageCount' => 0,
		);
	}

	/**
	 * CSS custom properties for composable hover "dim" (overlay tint + hover strength).
	 *
	 * @param array<string, mixed> $flat Flat gallery settings.
	 * @return string Declarations for `style=""` or empty when not applicable.
	 */
	private function gallery_hover_dim_style_value( array $flat ): string {
		$b = isset( $flat['hover_builder'] ) && is_array( $flat['hover_builder'] ) ? $flat['hover_builder'] : null;
		if ( ! is_array( $b ) ) {
			return '';
		}
		$card_raw = isset( $b['cardTreatment'] ) ? $b['cardTreatment'] : ( $b['cardtreatment'] ?? '' );
		$card     = sanitize_key( (string) $card_raw );
		$dim_raw  = isset( $b['dimOverlay'] ) ? $b['dimOverlay'] : ( $b['dimoverlay'] ?? false );
		$dim_on   = ( true === $dim_raw || 1 === $dim_raw || '1' === (string) $dim_raw );
		if ( 'dim' === $card ) {
			$dim_on = true;
		}
		if ( ! $dim_on ) {
			return '';
		}
		$color_raw = isset( $flat['hoverColor'] ) ? (string) $flat['hoverColor'] : 'rgba(0,0,0,.5)';
		$parsed    = self::parse_hover_dim_color( $color_raw );
		if ( null === $parsed ) {
			$parsed = array(
				'r' => 0,
				'g' => 0,
				'b' => 0,
				'a' => 0.5,
			);
		}
		$color = sprintf( '#%02x%02x%02x', $parsed['r'], $parsed['g'], $parsed['b'] );
		if ( isset( $flat['hoverOpacity'] ) ) {
			$opacity = (int) $flat['hoverOpacity'];
		} else {
			$opacity = (int) round( $parsed['a'] * 100 );
		}
		$opacity = min( 100, max( 0, $opacity ) );
		$alpha   = round( $opacity / 100, 4 );

		return sprintf(
			'--modula-hover-overlay-tint:%s;--modula-hover-dim-active-opacity:%s',
			$color,
			(string) $alpha
		);
	}

	/**
	 * Parse hex or rgba for hover dim tint (opaque RGB + separate opacity).
	 *
	 * @param string $raw Color string.
	 * @return array{r:int,g:int,b:int,a:float}|null
	 */
	private static function parse_hover_dim_color( string $raw ) {
		$value = trim( $raw );
		if ( '' === $value ) {
			return null;
		}
		if ( preg_match( '/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/', $value, $m ) ) {
			$h   = $m[1];
			$len = strlen( $h );
			if ( 3 === $len || 4 === $len ) {
				return array(
					'r' => (int) hexdec( $h[0] . $h[0] ),
					'g' => (int) hexdec( $h[1] . $h[1] ),
					'b' => (int) hexdec( $h[2] . $h[2] ),
					'a' => 4 === $len ? (float) ( hexdec( $h[3] . $h[3] ) / 255 ) : 1.0,
				);
			}
			return array(
				'r' => (int) hexdec( substr( $h, 0, 2 ) ),
				'g' => (int) hexdec( substr( $h, 2, 2 ) ),
				'b' => (int) hexdec( substr( $h, 4, 2 ) ),
				'a' => 8 === $len ? (float) ( hexdec( substr( $h, 6, 2 ) ) / 255 ) : 1.0,
			);
		}
		if ( preg_match( '/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9]*\.?[0-9]+))?\s*\)$/i', $value, $m ) ) {
			$a = isset( $m[4] ) ? (float) $m[4] : 1.0;
			return array(
				'r' => max( 0, min( 255, (int) $m[1] ) ),
				'g' => max( 0, min( 255, (int) $m[2] ) ),
				'b' => max( 0, min( 255, (int) $m[3] ) ),
				'a' => max( 0.0, min( 1.0, $a ) ),
			);
		}
		return null;
	}

	/**
	 * Factor identical tile presentation out of the inline Beta payload only.
	 * REST, extension filters and no-JavaScript markup keep complete items.
	 * The DOM data loader restores the item shape before runtime preparation.
	 *
	 * @param array $data Complete gallery bootstrap.
	 * @return array Compact inline bootstrap.
	 */
	private function compact_inline_items( array $data ): array {
		$items = $data['items'] ?? array();
		if ( ! is_array( $items ) || count( $items ) < 2 || isset( $data['itemDefaults'] ) ) {
			return $data;
		}
		$defaults = array();
		foreach ( array( 'itemClasses', 'linkClasses', 'itemAttributes', 'linkAttributes' ) as $field ) {
			$first = reset( $items );
			if ( ! is_array( $first ) || ! isset( $first[ $field ] ) || ! is_array( $first[ $field ] ) ) {
				continue;
			}
			$is_attributes = in_array( $field, array( 'itemAttributes', 'linkAttributes' ), true );
			$candidates    = $is_attributes ? $first[ $field ] : array( $field => $first[ $field ] );
			foreach ( $candidates as $key => $value ) {
				foreach ( $items as $item ) {
					$container = $is_attributes ? ( $item[ $field ] ?? null ) : $item;
					if ( ! is_array( $container ) || ! array_key_exists( $key, $container ) || $value !== $container[ $key ] ) {
						continue 2;
					}
				}
				if ( $is_attributes ) {
					$defaults[ $field ][ $key ] = $value;
				} else {
					$defaults[ $field ] = $value;
				}
				foreach ( $items as &$item ) {
					if ( $is_attributes ) {
						unset( $item[ $field ][ $key ] );
					} else {
						unset( $item[ $field ] );
					}
				}
				unset( $item );
			}
		}
		if ( $defaults ) {
			$data['itemDefaults'] = $defaults;
			$data['items']        = $items;
		}
		return $data;
	}

	/**
	 * Tiles the layout shows when it mounts: the bootstrap's items (Pro's
	 * pagination sends only the first page). A default active filter with
	 * client-side filtering can show fewer; the bootstrap does not say how many.
	 *
	 * @param array<string, mixed> $gallery_data Bootstrap payload.
	 * @return int
	 */
	private function count_tiles_at_mount( array $gallery_data ): int {
		return isset( $gallery_data['items'] ) && is_array( $gallery_data['items'] ) ? count( $gallery_data['items'] ) : 0;
	}

	private function render_output( $gallery_id, $settings, $gallery_data, $images ) {
		$grouped = isset( $settings['grouped'] ) && is_array( $settings['grouped'] ) ? $settings['grouped'] : array();
		$classes = $this->get_container_classes(
			$settings['align'],
			isset( $settings['flat'] ) && is_array( $settings['flat'] ) ? $settings['flat'] : array(),
			$grouped
		);
		// The shell reserves the mounted layout's height where its type can know it,
		// so mounting the gallery does not move the content below it.
		$height_reserve = Shell_Height_Reserve::for_shell(
			'modula-' . $gallery_id,
			$grouped,
			$this->count_tiles_at_mount( is_array( $gallery_data ) ? $gallery_data : array() ),
			// Read-only: `modula_uniform_mode` only picks a cell sizing mode, as the layout does from the same URL.
			$_GET // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		);
		$shell_declarations = $this->gallery_hover_dim_style_value( $settings['flat'] ) . ';' . $height_reserve['declarations'];

		ob_start();

		do_action( 'modula_before_gallery', $settings['flat'] );
		$shell_style = \Modula\V2\Modern_Gallery::gallery_shell_inline_style( $shell_declarations );
		?>
		<noscript>
			<style>
				.modula.modula-gallery{opacity:1!important;visibility:visible!important}
				.modula.modula-gallery.modula-gallery-modern::before{content:none!important}
				.modula.modula-gallery:not(.modula-gallery-initialized) .modula-items,
				.modula.modula-gallery:not(.modula-gallery-initialized) .filters,
				.modula.modula-gallery:not(.modula-gallery-initialized) .modula-pagination,
				.modula.modula-gallery:not(.modula-gallery-initialized) a.post-edit-link{
					visibility:visible!important;position:static!important;width:auto!important;height:auto!important;
					overflow:visible!important;clip:auto!important;white-space:normal!important;pointer-events:auto!important
				}
			</style>
		</noscript>
		<?php
		// The visitor bundle mounts React into the gallery root, which replaces the root's children, so
		// the items hooks print around the root to stay on the page (Back to album, schema.org, other
		// plugins' output). A callback whose output the React tree draws itself (such as Pro's gallery
		// title and Download all) skips Beta, by the 'beta' display context these pass or by its own check.
		do_action( 'modula_shortcode_before_items', $settings['flat'], null, $images, 'beta' );
		if ( '' !== $height_reserve['css'] ) {
			// Built by Shell_Height_Reserve from numbers and fixed tokens only; no stored text reaches it.
			echo '<style>' . $height_reserve['css'] . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		}
		?>
		<div id="modula-<?php echo esc_attr( $gallery_id ); ?>" class="<?php echo esc_attr( implode( ' ', $classes ) ); ?>" style="<?php echo esc_attr( $shell_style ); ?>" data-modula-lazy-load="<?php echo false === ( $settings['grouped']['performance']['lazyLoad'] ?? true ) ? '0' : '1'; ?>">
			<div class="modula-items">
				<?php $this->render_items( $images, $settings['flat'], $gallery_id ); ?>
			</div>
		</div>
		<script type="application/json" data-modula-gallery-id="modula-<?php echo esc_attr( $gallery_id ); ?>" data-modula-gallery>
			<?php
			// HEX_TAG: shortcode-rendered bodies (e.g. KaliForms) may contain literal </script> — without this,
			// the HTML parser closes this tag early and dumps the rest of the bootstrap JSON as visible page text.
			echo wp_json_encode( $this->compact_inline_items( $gallery_data ), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			?>
		</script>
		<?php
		// After the bootstrap JSON, which stays the root's next sibling (the data loader's lookup for a root without an id).
		do_action( 'modula_shortcode_after_items', $settings['flat'], null, $images, 'beta' );
		do_action( 'modula_after_gallery', $settings['flat'] );

		return ob_get_clean();
	}

	private function render_items( $images, $settings, $gallery_id ) {
		$settings                           = \Modula\V2\Motion\Motion_Settings::with_played_hover_builder( $settings );
		$settings['modula_display_context'] = 'public';
		foreach ( $images as $image ) {
			if ( is_array( $image ) && \Modula\V2\Images\Adapter::is_embedded_gallery_item( $image ) ) {
				echo $this->render_embedded_item_markup( $image, $settings ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
				continue;
			}
			if ( ! $this->is_valid_image( $image ) ) {
				continue;
			}

			$image = apply_filters( 'modula_shortcode_image_data', $image, $settings );

			$item_data = $this->item_processor->process( $image, $settings, $gallery_id, $images );
			$item_data = apply_filters( 'modula_shortcode_item_data', $item_data, $image, $settings, $images );

			if ( ! is_array( $item_data ) || empty( $item_data ) ) {
				continue;
			}

			$data = (object) $item_data;

			echo $this->render_item_html( $data ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		}
	}

	private function is_valid_image( $image ) {
		if ( ! isset( $image['id'] ) ) {
			return false;
		}

		$image_object      = get_post( $image['id'] );
		$item_is_not_image = ( is_wp_error( $image_object ) || ! $image_object || 'attachment' !== get_post_type( $image_object ) );

		return ! apply_filters( 'modula_check_item_not_image', $item_is_not_image, $image );
	}

	/**
	 * @param array<string, mixed> $images Raw rows.
	 */
	private function list_contains_embedded_items( $images ): bool {
		if ( ! is_array( $images ) ) {
			return false;
		}
		foreach ( $images as $row ) {
			if ( is_array( $row ) && \Modula\V2\Images\Adapter::is_embedded_gallery_item( $row ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Front HTML for v2 embedded rows (matches React shell classes where possible).
	 *
	 * @param array<string, mixed> $row      Normalized embedded row.
	 * @param array<string, mixed> $settings Flat settings.
	 * @return string
	 */
	private function render_embedded_item_markup( array $row, array $settings ) {
		// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- helpers return escaped attribute/HTML strings.
		$json_item = \Modula_Frontend_Adapter::convert_embedded_gallery_item_for_json( $row, $settings, 'public' );
		if ( empty( $json_item ) || ! is_array( $json_item ) ) {
			return '';
		}
		$kind            = \Modula\V2\Images\Adapter::get_item_kind( $row );
		$item_classes    = isset( $json_item['itemClasses'] ) && is_array( $json_item['itemClasses'] ) ? $json_item['itemClasses'] : array( 'modula-item', 'modula-item--embedded' );
		$item_attributes = isset( $json_item['itemAttributes'] ) && is_array( $json_item['itemAttributes'] ) ? $json_item['itemAttributes'] : array();
		$w               = isset( $json_item['width'] ) ? absint( $json_item['width'] ) : 2;
		$h               = isset( $json_item['height'] ) ? absint( $json_item['height'] ) : 2;
		ob_start();
		?>
		<div class="<?php echo esc_attr( implode( ' ', $item_classes ) ); ?>" <?php echo \Modula_Helper::generate_attributes( $item_attributes ); ?>>
			<div class="modula-item-overlay"></div>
			<div class="modula-item-content modula-item-content--embedded">
				<div class="modula-embedded-tile" style="<?php echo esc_attr( $this->embedded_tile_inline_style( $json_item, $kind ) ); ?>">
					<?php if ( \Modula\V2\Images\Adapter::ITEM_KIND_CONTENT_BLOCK === $kind ) : ?>
						<?php
						$title = isset( $json_item['title'] ) ? (string) $json_item['title'] : '';
						if ( '' !== $title ) :
							?>
							<div class="modula-embedded-block__title"><?php echo wp_kses_post( $title ); ?></div>
						<?php endif; ?>
						<?php
						$desc = isset( $json_item['description'] ) ? (string) $json_item['description'] : '';
						if ( '' !== $desc ) :
							?>
							<div class="modula-embedded-block__description"><?php echo wp_kses_post( wpautop( $desc ) ); ?></div>
						<?php endif; ?>
						<?php
						$body_out = isset( $json_item['blockBodyHtmlRendered'] )
							? (string) $json_item['blockBodyHtmlRendered']
							: \Modula_Frontend_Adapter::render_content_block_body_html( isset( $json_item['blockBodyHtml'] ) ? (string) $json_item['blockBodyHtml'] : '' );
						?>
						<div class="modula-embedded-block__body"><?php echo \Modula_Frontend_Adapter::kses_embedded_rendered_html( $body_out ); ?></div>
					<?php elseif ( \Modula\V2\Images\Adapter::ITEM_KIND_SHORTCODE === $kind ) : ?>
						<div class="modula-embedded-shortcode"><?php echo isset( $json_item['shortcodeHtml'] ) ? \Modula_Frontend_Adapter::kses_embedded_rendered_html( (string) $json_item['shortcodeHtml'] ) : ''; ?></div>
					<?php endif; ?>
				</div>
			</div>
		</div>
		<?php
		// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
		return (string) ob_get_clean();
	}

	/**
	 * @param array<string, mixed> $json_item Converted embedded item.
	 */
	private function embedded_tile_inline_style( array $json_item, string $kind ): string {
		$pad_preset = isset( $json_item['blockPaddingPreset'] ) ? (string) $json_item['blockPaddingPreset'] : 'default';
		$pad        = \Modula_Frontend_Adapter::content_block_padding_css( $pad_preset );
		$parts      = array( 'box-sizing:border-box', 'width:100%', 'height:100%', 'padding:' . $pad, 'overflow-x:hidden', 'overflow-y:auto' );
		if ( \Modula\V2\Images\Adapter::ITEM_KIND_CONTENT_BLOCK === $kind ) {
			$parts = array_merge(
				$parts,
				\Modula_Frontend_Adapter::content_block_background_css_parts( $json_item )
			);
			$bg    = isset( $json_item['blockBackgroundColor'] ) ? trim( (string) $json_item['blockBackgroundColor'] ) : '';
			if ( class_exists( 'Modula_Helper' ) && method_exists( 'Modula_Helper', 'sanitize_rgba_colour' ) ) {
				$bg = (string) \Modula_Helper::sanitize_rgba_colour( $bg );
			} elseif ( ! preg_match( '/^#[0-9a-fA-F]{3,8}$/', $bg ) ) {
				$bg = '';
			}
			if ( ! empty( $json_item['blockTextColor'] ) && preg_match( '/^#[0-9a-fA-F]{3,8}$/', (string) $json_item['blockTextColor'] ) ) {
				$parts[] = 'color:' . (string) $json_item['blockTextColor'];
			} else {
				$has_image = ! empty( $json_item['blockBackgroundImageUrl'] );
				$parts[]   = 'color:' . (
					$has_image
						? \Modula_Frontend_Adapter::solid_contrasting_hex_for_background( $bg )
						: \Modula_Frontend_Adapter::contrasting_hex_for_background( $bg )
				);
			}
			$font_preset = isset( $json_item['blockFontPreset'] ) ? (string) $json_item['blockFontPreset'] : 'default';
			$parts[]     = 'font-family:' . \Modula_Frontend_Adapter::content_block_font_family_css( $font_preset );
		}
		return implode( ';', $parts );
	}

	/**
	 * Shuffle gallery images with a seeded PRNG so order is random per page load but stable for REST pagination within that load.
	 *
	 * @param array $images Images to shuffle.
	 * @param int   $seed   Random seed (generated per page load when shuffle is enabled).
	 * @return array Shuffled images.
	 */
	private function shuffle_gallery_images( $images, $seed ) {
		if ( empty( $images ) || count( $images ) <= 1 ) {
			return $images;
		}

		mt_srand( (int) $seed ); // phpcs:ignore WordPress.WP.AlternativeFunctions.rand_seeding_mt_srand -- The shuffle must repeat for one seed across REST pages; wp_rand() cannot be seeded.

		$keys        = array_keys( $images );
		$random_keys = array();
		foreach ( $keys as $key ) {
			$random_keys[ $key ] = mt_rand(); // phpcs:ignore WordPress.WP.AlternativeFunctions.rand_mt_rand -- Drawn from the seed set above, so the order repeats; wp_rand() ignores it.
		}

		array_multisort( $random_keys, $images );

		mt_srand(); // phpcs:ignore WordPress.WP.AlternativeFunctions.rand_seeding_mt_srand -- Reseeds randomly so later mt_rand() calls on this request are not predictable.

		return $images;
	}

	private function get_container_classes( $align, $flat = array(), $grouped = array() ) {
		$classes = array( 'modula', 'modula-gallery', 'modula-gallery-modern' );

		if ( ! empty( $align ) ) {
			$classes[] = 'align' . esc_attr( $align );
		}

		/*
		 * Every visitor gallery stops its motion when the device asks for less,
		 * whatever `interaction.respectReducedMotion` says (maintainer, Motion
		 * ticket 05); the editor preview removes the class (useGalleryRootClasses).
		 */
		$classes[] = 'modula-respect-reduced-motion';

		$theme_inherit = false;
		if ( is_array( $grouped ) && isset( $grouped['pagination'] ) && is_array( $grouped['pagination'] ) ) {
			$raw = $grouped['pagination']['themeInheritControls'] ?? null;
			if ( true === $raw || 1 === $raw || '1' === $raw ) {
				$theme_inherit = true;
			} elseif ( is_string( $raw ) && 'true' === strtolower( trim( $raw ) ) ) {
				$theme_inherit = true;
			}
		}
		if ( $theme_inherit ) {
			$classes[] = 'modula--theme-inherit-controls';
		}

		return apply_filters(
			'modula_modern_shortcode_container_classes',
			$classes,
			array(
				'align'   => $align,
				'flat'    => $flat,
				'grouped' => $grouped,
			)
		);
	}

	private function render_item_html( $data ) {
		// phpcs:disable WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- item_data object uses camelCase keys from processor.
		// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- Modula_Helper attribute/icon helpers return escaped markup.
		if ( ! is_object( $data ) ) {
			$data = (object) (array) $data;
		}
		// Third-party filters may return partial item_data (e.g. after failed image URL init + video tweaks).
		if ( ! isset( $data->item_classes ) || ! is_array( $data->item_classes ) ) {
			$data->item_classes = array( 'modula-item' );
		}
		if ( ! isset( $data->item_attributes ) || ! is_array( $data->item_attributes ) ) {
			$data->item_attributes = array();
		}
		if ( ! isset( $data->link_classes ) || ! is_array( $data->link_classes ) ) {
			if ( isset( $data->link_attributes ) && is_array( $data->link_attributes ) && isset( $data->link_attributes['class'] ) ) {
				$lc                 = $data->link_attributes['class'];
				$data->link_classes = is_array( $lc ) ? $lc : array( $lc );
			} else {
				$data->link_classes = array( 'tile-inner', 'modula-item-link' );
			}
		}
		if ( ! isset( $data->link_attributes ) || ! is_array( $data->link_attributes ) ) {
			$data->link_attributes = array();
		}

		ob_start();
		$data->hide_socials = true;
		?>
		<div class="<?php echo esc_attr( implode( ' ', $data->item_classes ) ); ?>" <?php echo \Modula_Helper::generate_attributes( $data->item_attributes ); ?>>
			<div class="modula-item-overlay"></div>
			<div class="modula-item-content">
				<?php if ( modula_item_object_renders_link_overlay( $data ) ) : ?>
					<a<?php echo \Modula_Helper::generate_attributes( $data->link_attributes ); ?> class="<?php echo esc_attr( implode( ' ', $data->link_classes ) ); ?>"></a>
					<?php endif; ?>
					<?php echo $this->render_item_image( $data ); ?>
					<div class="figc<?php echo '' === $data->title ? ' no-title' : ''; ?><?php echo '' === $data->description ? ' no-description' : ''; ?>">
						<div class="figc-inner">
							<?php if ( ! $data->hide_title ) : ?>
								<div class="modula-title"><?php echo wp_kses_post( $data->title ); ?></div>
							<?php endif; ?>
							<?php if ( ! $data->hide_description && '' !== $data->description ) : ?>
								<p class="description"><?php echo wp_kses_post( $data->description ); ?></p>
							<?php endif; ?>
							<?php if ( ! $data->hide_socials && ! $data->socialDesktopCollapsed ) : ?>
								<div class="modula-social">
									<?php if ( $data->enableTwitter ) : ?>
										<a class="modula-icon-twitter" aria-label="<?php echo esc_html__( 'Share on X', 'modula-best-grid-gallery' ); ?>" <?php echo ( ! empty( $data->social_attributes ) ) ? \Modula_Helper::generate_attributes( $data->social_attributes ) : ''; ?> href="#"><?php echo \Modula_Helper::get_icon( 'twitter' ); ?></a>
									<?php endif; ?>
									<?php if ( $data->enableFacebook ) : ?>
										<a class="modula-icon-facebook" aria-label="<?php echo esc_html__( 'Share on Facebook', 'modula-best-grid-gallery' ); ?>" <?php echo ( ! empty( $data->social_attributes ) ) ? \Modula_Helper::generate_attributes( $data->social_attributes ) : ''; ?> href="#"><?php echo \Modula_Helper::get_icon( 'facebook' ); ?></a>
									<?php endif; ?>
									<?php if ( $data->enableWhatsapp ) : ?>
										<a class="modula-icon-whatsapp" aria-label="<?php echo esc_html__( 'Share on Whatsapp', 'modula-best-grid-gallery' ); ?>" <?php echo ( ! empty( $data->social_attributes ) ) ? \Modula_Helper::generate_attributes( $data->social_attributes ) : ''; ?> href="#"><?php echo \Modula_Helper::get_icon( 'whatsapp' ); ?></a>
									<?php endif; ?>
									<?php if ( $data->enablePinterest ) : ?>
										<a class="modula-icon-pinterest" aria-label="<?php echo esc_html__( 'Share on Pinterest', 'modula-best-grid-gallery' ); ?>" <?php echo ( ! empty( $data->social_attributes ) ) ? \Modula_Helper::generate_attributes( $data->social_attributes ) : ''; ?> href="#"><?php echo \Modula_Helper::get_icon( 'pinterest' ); ?></a>
									<?php endif; ?>
									<?php if ( $data->enableLinkedin ) : ?>
										<a class="modula-icon-linkedin" aria-label="<?php echo esc_html__( 'Share on LinkedIn', 'modula-best-grid-gallery' ); ?>" <?php echo ( ! empty( $data->social_attributes ) ) ? \Modula_Helper::generate_attributes( $data->social_attributes ) : ''; ?> href="#"><?php echo \Modula_Helper::get_icon( 'linkedin' ); ?></a>
									<?php endif; ?>
									<?php if ( $data->enableEmail ) : ?>
										<a class="modula-icon-email" aria-label="<?php echo esc_html__( 'Share by Email', 'modula-best-grid-gallery' ); ?>" <?php echo ( ! empty( $data->social_attributes ) ) ? \Modula_Helper::generate_attributes( $data->social_attributes ) : ''; ?> href="#"><?php echo \Modula_Helper::get_icon( 'email' ); ?></a>
									<?php endif; ?>
									<?php do_action( 'modula_extra_socials', $data ); ?>
								</div>
							<?php endif; ?>
						</div>
					</div>
			</div>
		</div>
		<?php
		// phpcs:enable WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase
		// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
		return ob_get_clean();
	}

	private function render_item_image( $data ) {
		// HTML and bootstrap use the attributes finalized by the same item filters.
		return $this->build_image_tag( $this->build_image_attributes( $data ), $data );
	}

	private function build_image_attributes( $data ) {
		$img_attrs = $data->img_attributes;

		if ( ! empty( $data->img_classes ) ) {
			$img_attrs['class'] = implode( ' ', $data->img_classes );
		}

		return $img_attrs;
	}

	private function build_image_tag( $img_attrs, $data ) {
		// phpcs:disable WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- item_data camelCase.
		if ( ! empty( $data->lazyLoad ) ) {
			$img_attrs['loading'] = 'lazy';
		}
		// phpcs:enable WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase

		return '<img ' . \Modula_Helper::generate_attributes( $img_attrs ) . ' />';
	}
}
