<?php
/**
 * HTML a filter hands the gallery shortcode or block in place of the gallery.
 *
 * @package Modula
 */

namespace Modula\V2\Shortcode;

defined( 'ABSPATH' ) || exit;

/**
 * Escapes the replacement HTML of `modula_pre_output_filter` and `modula_render_defaults_block`.
 *
 * Pro returns WordPress's password form there (a password-protected gallery) and its proofing
 * notices. Plain `wp_kses_post()` strips the form's `input` elements and the notice's `style`
 * element, so the allowed set is post content plus those.
 */
class Pre_Output_Html {

	/**
	 * Tags and attributes added to post content: the password form (core's
	 * get_the_password_form() and Pro's username and post_ID fields) and the
	 * proofing notice's inline stylesheet.
	 */
	const EXTRA_ALLOWED_HTML = array(
		'form'  => array(
			'action' => true,
			'class'  => true,
			'id'     => true,
			'method' => true,
		),
		'input' => array(
			'aria-describedby' => true,
			'autocomplete'     => true,
			'class'            => true,
			'id'               => true,
			'maxlength'        => true,
			'name'             => true,
			'pattern'          => true,
			'placeholder'      => true,
			'required'         => true,
			'size'             => true,
			'spellcheck'       => true,
			'type'             => true,
			'value'            => true,
		),
		'label' => array(
			'class' => true,
			'for'   => true,
			'id'    => true,
		),
		'style' => array(),
	);

	/**
	 * Password form elements that also take core's global attributes (aria-*, data-*, title, role, …).
	 *
	 * Core adds them to every post content element; `form` and `input` are not post content, so a
	 * site that customises `the_password_form` would otherwise lose them there.
	 */
	const GLOBAL_ATTRIBUTE_TAGS = array( 'form', 'input', 'label' );

	/**
	 * Allowed HTML, built on first use and kept for the request.
	 *
	 * @var array<string, array<string, bool>>|null
	 */
	private static $allowed_html = null;

	/**
	 * Post content tags with the extra tags' attributes merged into them.
	 *
	 * @return array<string, array<string, bool>> Tag => attributes, as wp_kses() takes them.
	 */
	public static function allowed_html() {
		if ( null !== self::$allowed_html ) {
			return self::$allowed_html;
		}
		$allowed = wp_kses_allowed_html( 'post' );
		foreach ( self::EXTRA_ALLOWED_HTML as $tag => $attributes ) {
			$existing        = isset( $allowed[ $tag ] ) && is_array( $allowed[ $tag ] ) ? $allowed[ $tag ] : array();
			$allowed[ $tag ] = array_merge( $existing, $attributes );
		}
		// Core's own list, so it follows core's additions; the function is marked private but has kept this contract since 3.5.
		foreach ( self::GLOBAL_ATTRIBUTE_TAGS as $tag ) {
			$allowed[ $tag ] = _wp_add_global_attributes( $allowed[ $tag ] );
		}
		self::$allowed_html = $allowed;
		return self::$allowed_html;
	}

	/**
	 * Escape a replacement for the gallery's output.
	 *
	 * @param mixed $html What the filter returned.
	 * @return string Escaped HTML; an empty string when the value is not a string.
	 */
	public static function sanitize( $html ) {
		if ( ! is_string( $html ) ) {
			return '';
		}
		return wp_kses( $html, self::allowed_html() );
	}
}
