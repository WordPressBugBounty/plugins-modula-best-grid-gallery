<?php
/** Post-write confirmation of requested values against meta stored as JSON. */
namespace Modula\V2\Abilities;

defined( 'ABSPATH' ) || exit;

final class Stored_Json {
	/**
	 * Whether a requested value reads back as `$stored` from JSON meta.
	 *
	 * The requested value goes through the JSON round trip the write applied before
	 * a strict comparison. WordPress 7.2 sanitizes a `number` input from 8 to 8.0,
	 * which JSON stores and reads back as the integer 8; a changed value, a string
	 * for a number or a fraction still differs. A value JSON cannot encode is
	 * unconfirmed.
	 *
	 * @param mixed $requested Value the operation asked to write.
	 * @param mixed $stored    Value decoded (associative) from the stored JSON.
	 */
	public static function matches( $requested, $stored ): bool {
		$json = wp_json_encode( $requested );
		return false !== $json && json_decode( $json, true ) === $stored;
	}
}
