<?php
/**
 * Translations of the settings labels PHP prints: gallery type names and editor group labels.
 *
 * @package Modula
 */

namespace Modula\V2\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Literal gettext calls for labels whose English source lives in the settings data files.
 *
 * The data files (`settings-v2-document.php` enum labels of `general.type`,
 * `settings-v2-editor-navigation.php` `groupLabels`) stay the source of the strings and the
 * JavaScript generator reads them; gettext needs literals, so PHP translates through this
 * catalogue, keyed by the English label. The data files are not translated where they are
 * written: the document is cached on first load, which can come before the plugin text domain
 * may load. tests/test-gettext-labels.php fails when a label has no entry here, or an entry no
 * longer has a label.
 */
class Label_Translations {

	/**
	 * Catalogue per locale, built on first use in that locale.
	 *
	 * @var array<string, array<string, string>>
	 */
	private static $catalogs = array();

	/**
	 * The translated label, or the English label itself when it has no entry.
	 *
	 * @param string $english English label from a settings data file.
	 * @return string
	 */
	public static function translate( $english ) {
		$catalog = self::catalog();
		return isset( $catalog[ $english ] ) ? $catalog[ $english ] : $english;
	}

	/**
	 * English labels the catalogue translates.
	 *
	 * @return string[]
	 */
	public static function source_labels() {
		return array_keys( self::catalog() );
	}

	/**
	 * English label => translation in the current locale.
	 *
	 * @return array<string, string>
	 */
	private static function catalog() {
		$locale = determine_locale();
		if ( ! isset( self::$catalogs[ $locale ] ) ) {
			self::$catalogs[ $locale ] = self::build_catalog();
		}
		return self::$catalogs[ $locale ];
	}

	/**
	 * @return array<string, string>
	 */
	private static function build_catalog() {
		return array(
			// Gallery types (`general.type` enumOptionLabels).
			'Masonry'           => __( 'Masonry', 'modula-best-grid-gallery' ),
			'Uniform grid'      => __( 'Uniform grid', 'modula-best-grid-gallery' ),
			'Fit grid'          => __( 'Fit grid', 'modula-best-grid-gallery' ),
			'Tiles'             => __( 'Tiles', 'modula-best-grid-gallery' ),
			'Custom grid'       => __( 'Custom grid', 'modula-best-grid-gallery' ),
			'Polaroid'          => __( 'Polaroid', 'modula-best-grid-gallery' ),
			'Slider'            => __( 'Slider', 'modula-best-grid-gallery' ),
			'Showcase'          => __( 'Showcase', 'modula-best-grid-gallery' ),
			'Template'          => __( 'Template', 'modula-best-grid-gallery' ),
			'Freeform'          => __( 'Freeform', 'modula-best-grid-gallery' ),
			'Bento'             => __( 'Bento', 'modula-best-grid-gallery' ),
			'Video gallery'     => __( 'Video gallery', 'modula-best-grid-gallery' ),
			'BnB (hero + grid)' => __( 'BnB (hero + grid)', 'modula-best-grid-gallery' ),
			'Justified grid'    => __( 'Justified grid', 'modula-best-grid-gallery' ),
			'Parallax'          => __( 'Parallax', 'modula-best-grid-gallery' ),
			'Story'             => __( 'Story', 'modula-best-grid-gallery' ),
			// Editor group labels (`editorNavigation.groupLabels`); Slider, Story, Showcase and Template are above.
			'General'           => __( 'General', 'modula-best-grid-gallery' ),
			'Layout'            => __( 'Layout', 'modula-best-grid-gallery' ),
			'Responsive'        => __( 'Responsive', 'modula-best-grid-gallery' ),
			'Performance'       => __( 'Performance', 'modula-best-grid-gallery' ),
			'Captions & titles' => __( 'Captions & titles', 'modula-best-grid-gallery' ),
			'Hover'             => __( 'Hover', 'modula-best-grid-gallery' ),
			'Style'             => __( 'Style', 'modula-best-grid-gallery' ),
			'Loading effects'   => __( 'Loading effects', 'modula-best-grid-gallery' ),
			'Lightbox'          => __( 'Lightbox', 'modula-best-grid-gallery' ),
			'Video'             => __( 'Video', 'modula-best-grid-gallery' ),
			'Slideshow'         => __( 'Slideshow', 'modula-best-grid-gallery' ),
			'Social'            => __( 'Social', 'modula-best-grid-gallery' ),
			'Filters'           => __( 'Filters', 'modula-best-grid-gallery' ),
			'Pagination'        => __( 'Pagination', 'modula-best-grid-gallery' ),
			'Deeplink'          => __( 'Deeplink', 'modula-best-grid-gallery' ),
			'Password protect'  => __( 'Password protect', 'modula-best-grid-gallery' ),
			'Image Guardian'    => __( 'Image Guardian', 'modula-best-grid-gallery' ),
			'Download'          => __( 'Download', 'modula-best-grid-gallery' ),
			'Zoom'              => __( 'Zoom', 'modula-best-grid-gallery' ),
			'Watermark'         => __( 'Watermark', 'modula-best-grid-gallery' ),
			'EXIF'              => __( 'EXIF', 'modula-best-grid-gallery' ),
			'Image licensing'   => __( 'Image licensing', 'modula-best-grid-gallery' ),
			'Comments'          => __( 'Comments', 'modula-best-grid-gallery' ),
			'Image proofing'    => __( 'Image proofing', 'modula-best-grid-gallery' ),
			'Instagram'         => __( 'Instagram', 'modula-best-grid-gallery' ),
			'Presets'           => __( 'Presets', 'modula-best-grid-gallery' ),
		);
	}
}
