<?php
/**
 * Compatibility for the retired extension toggle. Lite offers no toggle and contributes no
 * explanation for it; Pro 3.0.26's Site_Executor still calls rejected().
 */
namespace Modula\V2\Abilities;

defined( 'ABSPATH' ) || exit;

final class Site_Explanation {
	/**
	 * An authorized feature rejection consumes its request identity without a hook effect.
	 * An already retained result is returned unchanged and is not applied again.
	 *
	 * @param array<string,mixed>            $input
	 * @param array<int,array<string,mixed>> $blockers
	 * @return array<string,mixed>
	 */
	public static function rejected( string $name, array $input, array $blockers ): array {
		return Requests::reject_feature( $name, $input, $blockers, 'This extension toggle operation is not currently executable.' );
	}
}
