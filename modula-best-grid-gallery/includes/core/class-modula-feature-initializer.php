<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Feature initializer for Modula plugin.
 *
 * Responsible for initializing plugin features like telemetry, offers, and compatibility checks.
 *
 * @since 2.0.0
 */
class Modula_Feature_Initializer {

	/**
	 * Initialize telemetry integration.
	 *
	 * @since 2.12.20
	 * @return void
	 */
	public function init_telemetry(): void {
		new Modula_Telemetry_Integration();
	}

	/**
	 * Check for compatibility issues.
	 *
	 * @since 2.11.0
	 * @return void
	 */
	public function check_compatibility(): void {
		if ( is_admin() && function_exists( 'modula_incompatible_pro_admin_notice' ) ) {
			add_action( 'admin_notices', 'modula_incompatible_pro_admin_notice' );
		}

		// Decided inside the callback: Pro's constants are defined after Lite boots.
		if ( is_admin() && function_exists( 'modula_outdated_pro_extension_notice' ) ) {
			add_action( 'admin_notices', 'modula_outdated_pro_extension_notice' );
			add_action( 'network_admin_notices', 'modula_outdated_pro_extension_notice' );
		}

		if ( ! is_admin() || ! class_exists( 'Modula\Compatibility\Ai_Compatibility' ) ) {
			return;
		}

		new Modula\Compatibility\Ai_Compatibility();
	}
}
