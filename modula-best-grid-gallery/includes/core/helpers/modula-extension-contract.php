<?php
/**
 * Global entry points of the Lite–Pro extension contract (ADR 0062). Loaded
 * eagerly, so Pro can guard its calls with `function_exists` (which does not
 * reach the autoloader).
 *
 * @package Modula
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Whether Lite accepts Pro's copy of a moved feature. Pro asks once per feature
 * and registers that feature whole, or not at all.
 *
 * @param string $feature      Feature slug.
 * @param int    $pro_contract MODULA_PRO_EXTENSION_CONTRACT.
 * @return bool False for a feature Lite still carries, an older contract or malformed input.
 */
function modula_extension_accepts( $feature, $pro_contract ) {
	return \Modula\V2\Extension_Contract::accepts( $feature, $pro_contract );
}

/**
 * Admin notice (single-site and network admin): the active Pro predates the
 * move, and the features Lite no longer carries wait for its update. Shown
 * only to users who can update plugins, and only while a feature waits: with
 * nothing moved there is nothing to update for. Not dismissible.
 *
 * @return void
 */
function modula_outdated_pro_extension_notice() {
	if ( ! current_user_can( 'update_plugins' ) ) {
		return;
	}

	$labels = \Modula\V2\Extension_Contract::waiting_labels();
	if ( array() === $labels ) {
		return;
	}

	$message = \Modula\V2\Extension_Contract::notice_message( $labels, self_admin_url( 'plugins.php' ) );

	if ( function_exists( 'wp_admin_notice' ) ) {
		wp_admin_notice(
			$message,
			array(
				'type'        => 'error',
				'dismissible' => false,
			)
		);
		return;
	}

	echo '<div class="notice notice-error"><p>' . wp_kses_post( $message ) . '</p></div>';
}
