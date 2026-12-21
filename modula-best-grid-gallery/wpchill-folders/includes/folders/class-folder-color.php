<?php
/**
 * Shared palette for media folder colors and collection labels.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Folders;

defined( 'ABSPATH' ) || exit;

/**
 * Class Folder_Color
 */
final class Folder_Color {

	/**
	 * Canonical palette. Keep in sync with src/foldersEntitlement.js.
	 *
	 * @return string[]
	 */
	public static function palette() {
		return array(
			'#d63638',
			'#e26f56',
			'#dba617',
			'#00a32a',
			'#2271b1',
			'#3858e9',
			'#9b51e0',
			'#787c82',
		);
	}

	/**
	 * Normalize a palette colour.
	 *
	 * Empty input clears the colour when $allow_empty is true.
	 *
	 * @param mixed $color       Raw colour.
	 * @param bool  $allow_empty Whether empty means "no colour".
	 * @return string|null|\WP_Error|array{code:string,message:string,data?:array}
	 */
	public static function sanitize( $color, $allow_empty = true ) {
		if ( null === $color || '' === trim( (string) $color ) ) {
			if ( $allow_empty ) {
				return null;
			}
			return self::invalid();
		}

		$hex = strtolower( trim( (string) $color ) );
		if ( isset( $hex[0] ) && '#' !== $hex[0] ) {
			$hex = '#' . $hex;
		}

		foreach ( self::palette() as $allowed ) {
			if ( strtolower( $allowed ) === $hex ) {
				return $allowed;
			}
		}

		return self::invalid();
	}

	/**
	 * @return \WP_Error|array{code:string,message:string,data:array}
	 */
	private static function invalid() {
		$message = function_exists( '__' )
			? __( 'Choose a colour from the palette.', 'modula-best-grid-gallery' )
			: 'Choose a colour from the palette.';
		if ( class_exists( '\WP_Error', false ) ) {
			return new \WP_Error(
				'wpchill_folders_invalid_color',
				$message,
				array( 'status' => 400 )
			);
		}
		return array(
			'code'    => 'wpchill_folders_invalid_color',
			'message' => $message,
			'data'    => array( 'status' => 400 ),
		);
	}
}
