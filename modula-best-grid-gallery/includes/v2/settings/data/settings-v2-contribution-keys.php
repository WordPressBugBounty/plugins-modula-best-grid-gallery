<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The settings keys Lite presents for Modula Pro to register (ADR 0062, part 1).
 *
 * Read by Settings_Schema_Document, which refuses a contribution for any other
 * key, and by Registry, whose reducer leaves every other key alone. A move
 * ticket adds its keys here in the change that leaves Lite only the
 * presentation entry of a feature (its name, navigation place, PRO pill and
 * upsell copy).
 *
 * - `groups`: group ids whose fields Pro registers.
 * - `fields`: single `group.key` fields inside a free group.
 * - `values`: `group.key` => array( 'values' => paid value names, 'fallback' => optional value sent
 *   in place of an unregistered one; the field's default when omitted ).
 * - `items`: per-image field keys.
 *
 * @package Modula
 */

return array(
	/*
	 * A gallery's own licensing settings (paid-code-to-pro 40); Lite keeps the site-wide ones.
	 * Zoom's magnifier (ticket 31). Image Guardian (ticket 32). Download (ticket 33). EXIF (ticket 34).
	 * A photo's own link and the lightbox slideshow (ticket 35).
	 */
	'groups' => array( 'licensing', 'zoom', 'protection', 'download', 'exif', 'deeplink', 'slideshow' ),
	/*
	 * The lightbox's Zoom button (ticket 31), download and Download all buttons (ticket 33).
	 * Freeform's composition (ticket 43): the group has no other field, and abilities present
	 * an unregistered field by its path.
	 */
	'fields' => array( 'lightbox.zoom', 'lightbox.download', 'lightbox.downloadAllButton', 'freeform.placements' ),
	'values' => array(
		'general.type' => array(
			// The paid gallery types, in the order they moved (tickets 22 and 30).
			'values'   => array( 'bento', 'bnb', 'story', 'parallax-masonry', 'showcase', 'slider', 'video', 'freeform' ),
			// Masonry, the client's default type; not the shortcode's `creative-gallery` fallback.
			'fallback' => 'grid',
		),
		/*
		 * The premium hover presets (ticket 38), named in the animation catalog: each value's
		 * entry carries the preset's catalog row (Animation_Catalog::presets()). An image's
		 * own hover preset (Item_Fields) takes the same names. Without Pro a stored one is
		 * sent as the field default, `auto`.
		 */
		'motion.hover' => array(
			'values' => array_keys( \Modula\V2\Motion\Animation_Catalog::premium_hover_names() ),
		),
	),
	'items'  => array(),
);
