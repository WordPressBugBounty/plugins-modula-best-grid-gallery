<?php
// Build tool, shipped in the plugin package (ADR 0011): it defines ABSPATH and
// writes into the plugin folder, so it must never run from a web request.
if ( 'cli' !== PHP_SAPI ) {
	exit;
}

/**
 * Regenerate apps/gallery-editor/generated/modula-settings-schema-v2.json,
 * modula-settings-form-schema.js, modula-settings-editor-structure.js (bundled by the settings-editor webpack build).
 * from Field_Registry + includes/v2/settings/data/settings-v2-document.php (canonical types in PHP),
 * and modula-animation-catalog.js from includes/v2/motion/data/animation-catalog.php,
 * plus its runtime projection apps/gallery-shared/motion/modula-motion-runtime.json
 * (committed; bundled by the frontend gallery and the preview).
 *
 * Usage (repo root): php scripts/generate-modula-settings-schemas.php
 *
 * Requires PHP on the machine (CI/build): no WordPress bootstrap needed; hooks run only if WP loaded.
 *
 * @package Modula
 */

$root = dirname( __DIR__ );

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', $root . '/' );
}

if ( ! defined( 'MODULA_PATH' ) ) {
	define( 'MODULA_PATH', $root . '/' );
}

require_once MODULA_PATH . 'includes/v2/autoload.php';

\Modula\V2\Settings\Settings_Schema_Exporter::run( $root );

echo 'Wrote apps/gallery-editor/generated/modula-settings-schema-v2.json, modula-settings-form-schema.js, modula-settings-editor-structure.js, modula-animation-catalog.js and apps/gallery-shared/motion/modula-motion-runtime.json', PHP_EOL;
