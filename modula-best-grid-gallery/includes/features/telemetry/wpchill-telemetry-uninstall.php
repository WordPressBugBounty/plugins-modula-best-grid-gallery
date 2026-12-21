<?php

/**
 * Telemetry's part of Modula's uninstall form: Modula_Uninstall::modula_uninstall_plugin() includes it.
 *
 * That is an AJAX request, where core does not define WP_UNINSTALL_PLUGIN. A check for that constant
 * here ended the request, so nothing below ran and the form never reached deactivate_plugins().
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// Clean up telemetry data
if ( class_exists( 'WPChill_Telemetry_Core' ) ) {
	WPChill_Telemetry_Core::cleanup();
}

// Clean up any remaining options
delete_option( 'modula_telemetry_registration_sent' );
delete_option( 'modula_telemetry_opted_out' );
delete_option( 'modula_telemetry_install_uuid' );
