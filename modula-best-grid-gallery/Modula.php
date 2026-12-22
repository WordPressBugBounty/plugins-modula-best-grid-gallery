<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
* Plugin Name:              Modula
* Plugin URI:               https://wp-modula.com/
* Description:              Modula is the most powerful, user-friendly WordPress gallery plugin. Add galleries, masonry grids and more in a few clicks.
* Author:                   WPChill
* Version:                  3.0.25
* Author URI:               https://www.wpchill.com/
* License:                  GPLv3 or later
* License URI:              http://www.gnu.org/licenses/gpl-3.0.html
* Requires at least:        6.9
* Requires PHP:             7.4
* Text Domain:              modula-best-grid-gallery
* Domain Path:              /languages
*
* Copyright 2015-2017       GreenTreeLabs       diego@greentreelabs.net
* Copyright 2017-2020       MachoThemes         hello@wp-modula.com
* Copyright 2020            WPchill             hello@wp-modula.com
*
* Original Plugin URI:      https://modula.greentreelabs.net/
* Original Author URI:      https://greentreelabs.net
* Original Author:          https://profiles.wordpress.org/greentreelabs/
*
* NOTE:
* GreenTreeLabs transferred ownership rights on: 03/29/2017 06:34:07 PM when ownership was handed over to MachoThemes
* The MachoThemes ownership period started on: 03/29/2017 06:34:08 PM
* SVN commit proof of ownership transferral: https://plugins.trac.wordpress.org/changeset/1607943/modula-best-grid-gallery
*
* MachoThemes has transferred ownership to WPChill on: 5th of November, 2020. WPChill is a rebrand & restructure of MachoThemes.
*
* This program is free software; you can redistribute it and/or modify
* it under the terms of the GNU General Public License, version 3, as
* published by the Free Software Foundation.
*
* This program is distributed in the hope that it will be useful,
* but WITHOUT ANY WARRANTY; without even the implied warranty of
* MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
* GNU General Public License for more details.
*
* You should have received a copy of the GNU General Public License
* along with this program; if not, write to the Free software
* Foundation, Inc., 51 Franklin St, Fifth Floor, Boston, MA  02110-1301  USA
*/

/*
 * Version gate. WordPress refuses to install or activate the plugin below the versions in the
 * header above, but a site can still load it there (a PHP downgrade, a copied plugins folder).
 * Every other file of the plugin needs PHP 7.4, so this file must parse on PHP 5.6: no type
 * declarations, no `??`, no short closures. Nothing is defined before the gate, so Pro, which
 * looks for MODULA_LITE_VERSION, finds Lite missing.
 */

/**
 * The lowest PHP and WordPress versions Modula's code runs on. Keep them equal to the
 * `Requires PHP` and `Requires at least` headers above and in readme.txt.
 *
 * @since 3.0.23
 * @return array{php: string, wp: string}
 */
function modula_minimum_versions() {
	return array(
		'php' => '7.4',
		'wp'  => '6.9',
	);
}

/**
 * Whether Modula's code runs on these versions.
 *
 * A WordPress pre-release of the minimum (6.9-RC1) is older than the minimum, as version_compare()
 * orders it; a development build of a later version (6.9.1-alpha-61000) is not.
 *
 * @since 3.0.23
 * @param string $php_version PHP version, PHP_VERSION.
 * @param string $wp_version  WordPress version, get_bloginfo( 'version' ).
 * @return bool
 */
function modula_meets_requirements( $php_version, $wp_version ) {
	$minimum = modula_minimum_versions();

	return version_compare( $php_version, $minimum['php'], '>=' ) && version_compare( $wp_version, $minimum['wp'], '>=' );
}

/**
 * Tells an administrator that Modula is not running on this site's PHP or WordPress version.
 *
 * @since 3.0.23
 * @return void
 */
function modula_requirements_notice() {
	if ( ! current_user_can( 'activate_plugins' ) ) {
		return;
	}

	$minimum = modula_minimum_versions();

	printf(
		'<div class="notice notice-error"><p>%s</p></div>',
		esc_html(
			sprintf(
				/* translators: 1: lowest PHP version, 2: lowest WordPress version, 3: PHP version of the site, 4: WordPress version of the site. */
				__( 'Modula needs PHP %1$s and WordPress %2$s or later, and is not running. This site has PHP %3$s and WordPress %4$s.', 'modula-best-grid-gallery' ),
				$minimum['php'],
				$minimum['wp'],
				PHP_VERSION,
				get_bloginfo( 'version' )
			)
		)
	);
}

if ( ! modula_meets_requirements( PHP_VERSION, get_bloginfo( 'version' ) ) ) {
	add_action( 'admin_notices', 'modula_requirements_notice' );
	// A network-activated install is managed from Network Admin, which fires its own hook.
	add_action( 'network_admin_notices', 'modula_requirements_notice' );
	return;
}

/**
 * Define Constants
 *
 * @since    2.0.2
 */

define( 'MODULA_LITE_VERSION', '3.0.25' );
define( 'MODULA_PATH', plugin_dir_path( __FILE__ ) );
define( 'MODULA_URL', plugin_dir_url( __FILE__ ) );
defined( 'MODULA_PRO_STORE_URL' ) || define( 'MODULA_PRO_STORE_URL', 'https://wp-modula.com' );
defined( 'MODULA_PRO_STORE_UPGRADE_URL' ) || define( 'MODULA_PRO_STORE_UPGRADE_URL', 'https://wp-modula.com/pricing' );
// Where customers find their license key and download Modula Pro.
defined( 'MODULA_PRO_STORE_ACCOUNT_URL' ) || define( 'MODULA_PRO_STORE_ACCOUNT_URL', 'https://wp-modula.com/my-account/' );
define( 'MODULA_FILE', plugin_basename( __FILE__ ) );

define( 'MODULA_LITE_TRANSLATE', dirname( plugin_basename( __FILE__ ) ) . '/languages' );

define( 'MODULA_CPT_NAME', 'modula-gallery' );
define( 'MODULA_AI_ENDPOINT', 'https://ai.wpchill.com' );

/**
 * The code that runs during plugin activation.
 * This action is documented in includes/class-modula-activator.php
 */
function modula_activate() {}

register_activation_hook( __FILE__, 'modula_activate' );

/**
 * The core plugin class that is used to define internationalization,
 * admin-specific hooks, and public-facing site hooks.
 */
require plugin_dir_path( __FILE__ ) . 'includes/class-modula.php';

// Once-per-version cleanups after an update (activation hooks do not run on update).
require plugin_dir_path( __FILE__ ) . 'includes/core/class-modula-upgrade.php';

// Action Scheduler
require_once plugin_dir_path( __FILE__ ) . 'includes/libraries/action-scheduler/action-scheduler.php';

/**
 * Begins execution of the plugin.
 *
 * Since everything within the plugin is registered via hooks,
 * then kicking off the plugin from this point in the file does
 * not affect the page life cycle.
 *
 * @since    2.0.0
 */
function modula_run() {
	// Lite does not reorder the plugin list: Pro waits for Lite on its own (it
	// boots on plugins_loaded when WordPress includes it before Lite).
	new Modula();
	Modula_Upgrade::register();
}

modula_run();
