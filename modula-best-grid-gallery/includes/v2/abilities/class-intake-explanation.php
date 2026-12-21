<?php
/**
 * The refusal of a ZIP or server-folder intake operation that Availability
 * blocks. No file, upload, or source effect.
 *
 * Until paid-code-to-pro 07 this class also offered explanatory stubs for the
 * three operations without Pro; they are Lite's own now (`Intake_Executor`).
 * `rejected()` stays: Lite's executors use it, and so do Pro up to 3.0.25's
 * `Intake_Executor`, `Intake_Server` and `Intake_Provider::gate()` (unreachable
 * on this Lite, whose own executors win; Pro 3.0.26 contributes none here).
 *
 * @package Modula
 */

namespace Modula\V2\Abilities;

defined( 'ABSPATH' ) || exit;

final class Intake_Explanation {
	/**
	 * @param array<string,mixed>            $input
	 * @param array<int,array<string,mixed>> $blockers
	 * @return array<string,mixed>
	 */
	public static function rejected( string $name, array $input, array $blockers ): array {
		$request         = is_string( $input['request_id'] ?? null ) ? $input['request_id'] : '';
		$out             = Requests::outcome( $request, 'rejected', 'feature_unavailable', 'This import operation is not currently executable.', $name );
		$out['blockers'] = $blockers;
		if ( ! Contract::is_mutation( $name ) || '' === $request ) {
			return $out;
		}
		$existing = Requests::existing( $input, $name );
		if ( null !== $existing ) {
			return $existing;
		}
		$claimed = Requests::claim( $input, $name );
		if ( null !== $claimed ) {
			return $claimed;
		}
		return Requests::finish( $request, $out );
	}
}
