<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The Getting Started page (Getting Started, About us and Partners views).
 *
 * Registers the submenu page and loads the React app that draws it, with the
 * data the app can't hold itself.
 *
 * @since      2.0.0
 */
class Modula_Dashboard {

	private $menu_slug;
	private $plugin_file;
	private $plugin_cpt;
	private $plugin_link;
	private $readme_parser;

	public function __construct( $plugin_file, $plugin_cpt, $links ) {

		$this->plugin_file   = $plugin_file;
		$this->plugin_cpt    = $plugin_cpt;
		$this->plugin_link   = $links;
		$this->readme_parser = new Modula_Readme_Parser( MODULA_PATH . 'readme.txt' );

		$this->menu_slug = 'wpchill-dashboard';

		// After WPChill enqueues its bubble (priority 10), which the app's bell replaces.
		add_action( 'admin_enqueue_scripts', array( $this, 'getting_started_scripts' ), 20 );

		add_filter( 'admin_menu', array( $this, 'add_dashboard_menu_item' ), 99, 1 );

		// Clear all notices
		add_action( 'in_admin_header', array( $this, 'clear_admin_notices' ), 99 );

		add_action( 'admin_init', array( $this, 'redirect_to_list_or_dash' ) );
	}

	/**
	 * Adds dashboard to addon's admin menu
	 *
	 * @return void
	 *
	 * @since 2.7.5
	 */
	public function add_dashboard_menu_item() {
		add_submenu_page(
			'edit.php?post_type=' . $this->plugin_cpt,
			esc_html__( 'Getting Started', 'modula-best-grid-gallery' ),
			esc_html__( 'Getting Started', 'modula-best-grid-gallery' ),
			'manage_options',
			$this->menu_slug,
			array(
				$this,
				'dashboard_view',
			),
			0
		);
	}

	public function clear_admin_notices() {

		if ( $this->is_dashboard() ) {
			remove_all_actions( 'user_admin_notices' );
			remove_all_actions( 'admin_notices' );
		}
	}

	/**
	 * The view the dashboard page shows, from its `tab` query value. A missing
	 * or unknown value shows Getting Started.
	 *
	 * @return string 'general' (Getting Started), 'about' or 'partners'.
	 */
	private function current_view() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only choice of what to show.
		$tab = isset( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : '';

		if ( in_array( $tab, array( 'about', 'partners' ), true ) ) {
			return $tab;
		}

		return 'general';
	}

	/**
	 * Prints the Getting Started app's mount point; the app draws every view.
	 *
	 * @return void
	 */
	public function dashboard_view() {
		echo '<div id="modula-getting-started"></div>';
	}

	/**
	 * Check if dashboard page
	 *
	 * @param $return
	 *
	 * @return bool|mixed
	 * @since 2.5.3
	 */

	public function is_dashboard() {

		if ( isset( $_GET['page'] ) && 'wpchill-dashboard' === $_GET['page'] ) {
			return true;
		}

		return false;
	}

	/**
	 * Loads the Getting Started app with the data it can't hold itself, and
	 * removes the floating WPChill bubble, which the app's header bell
	 * replaces.
	 *
	 * @return void
	 */
	public function getting_started_scripts() {
		if ( ! $this->is_dashboard() ) {
			return;
		}

		$scripts = Modula\Scripts::get_instance();
		$scripts->load_js_asset( 'modula-getting-started', 'assets/js/admin/getting-started' );
		$scripts->load_css_asset( 'modula-getting-started', 'assets/js/admin/getting-started' );

		Modula_Admin_Assets::add_notifications_icon( 'modula-getting-started', 'modulaGettingStartedNotifications' );

		wp_add_inline_script(
			'modula-getting-started',
			'window.modulaGettingStarted = ' . wp_json_encode( $this->getting_started_data() ) . ';',
			'before'
		);

		Modula_Admin_Assets::dequeue_wpchill_notification_bubble();
	}

	/**
	 * The Getting Started app's data.
	 *
	 * @return array{
	 *     view: string,
	 *     links: array<string, string>,
	 *     useCases: array<int, array{question: string, answer: string}>,
	 *     partners?: array<int, array<string, mixed>>|null
	 * } The view to show (see current_view()); where the cards and the help
	 *   box lead (keyed by documentation, settings, galleries, extensions,
	 *   supportForum and aboutUs); the common use cases; and, on Partners
	 *   only, the partner plugins (see partners()).
	 */
	private function getting_started_data() {
		$links = array(
			'documentation' => $this->plugin_link['documentation'],
			'settings'      => admin_url( 'edit.php?post_type=' . $this->plugin_cpt . '&page=modula' ),
			'galleries'     => admin_url( 'edit.php?post_type=' . $this->plugin_cpt ),
			'extensions'    => $this->plugin_link['extensions'],
			'supportForum'  => $this->plugin_link['support'],
			'aboutUs'       => 'https://wpchill.com/about/',
		);

		$data = array(
			'view'     => $this->current_view(),
			'links'    => array_map( 'esc_url_raw', $links ),
			'useCases' => $this->common_use_cases(),
		);

		// Only Partners checks which partner plugins are active.
		if ( 'partners' === $data['view'] ) {
			$data['partners'] = $this->partners();
		}

		return $data;
	}

	/**
	 * The partner plugins, as the Partners view shows them.
	 *
	 * @return array<int, array{
	 *     name: string,
	 *     version: string,
	 *     description: string,
	 *     image: string,
	 *     url: string,
	 *     active: bool
	 * }> The partners in the list's order (see partner_list()). `version` is
	 *   an empty string, which the view leaves out; the app also accepts null
	 *   (no partners) and shows a notice for it.
	 */
	private function partners() {
		return array_map( array( $this, 'partner_entry' ), $this->partner_list() );
	}

	/**
	 * The partner list. It was requested from wp-modula.com/parteners.json on
	 * the Partners view; the WordPress.org guidelines allow no such request, so
	 * it is a copy of that file taken on 2026-11-28, without the version
	 * numbers, which only stay right while fetched. The icons are copies of the
	 * plugins' WordPress.org icons and ship in assets/images/dashboard/partners/,
	 * so the view loads nothing from another host.
	 *
	 * @return array<int, array<string, string>>
	 */
	private function partner_list() {
		$icons = MODULA_URL . 'assets/images/dashboard/partners/';

		return array(
			array(
				'name'        => 'Strong Testimonials',
				'description' => 'Strong Testimonials is a powerful testimonial plugin that allows you to display testimonials in a beautiful and professional way. It comes with a variety of features, including multiple layouts, custom fields, and shortcodes.',
				'slug'        => 'strong-testimonials',
				'image'       => $icons . 'strong-testimonials.png',
				'path'        => 'strong-testimonials/strong-testimonials.php',
				'url'         => 'https://strongtestimonials.com/',
			),
			array(
				'name'        => 'Download Monitor',
				'description' => 'Download Monitor is a powerful download manager plugin for handling downloadable files, adding download links to your posts or pages, and tracking downloads.',
				'slug'        => 'download-monitor',
				'image'       => $icons . 'download-monitor.png',
				'path'        => 'download-monitor/download-monitor.php',
				'url'         => 'https://download-monitor.com/',
			),
			array(
				'name'        => 'Kali Forms',
				'description' => 'Kali Forms makes it easy to create powerful contact forms, payment forms, feedback forms and more for your website without the hassle.',
				'slug'        => 'kali-forms',
				'image'       => $icons . 'kali-forms.svg',
				'path'        => 'kali-forms/kali-forms.php',
				'url'         => 'https://kaliforms.com/',
			),
			array(
				'name'        => 'FastPixel',
				'description' => 'Have you ever wished your website scored 90+ on Google PageSpeed Insights, GTMetrix and other website performance analysis tools?',
				'slug'        => 'fastpixel-website-accelerator',
				'image'       => $icons . 'fastpixel-website-accelerator.gif',
				'path'        => 'fastpixel-website-accelerator/fastpixel.php',
				'url'         => 'https://fastpixel.io',
			),
		);
	}

	/**
	 * One partner card's data. Text is plain and URLs are escaped, as the app
	 * prints them.
	 *
	 * @param array $partner One entry of partner_list().
	 * @return array See partners().
	 */
	private function partner_entry( $partner ) {
		$path = ! empty( $partner['path'] ) && is_string( $partner['path'] ) ? $partner['path'] : $partner['slug'] . '/' . $partner['slug'] . '.php';

		// Escaping drops an unsafe address, which then also gets the default.
		$image = isset( $partner['image'] ) && is_string( $partner['image'] ) ? esc_url_raw( $partner['image'] ) : '';
		if ( '' === $image ) {
			$image = esc_url_raw( plugin_dir_url( $this->plugin_file ) . 'assets/images/dashboard/blog-default.png' );
		}

		return array(
			'name'        => wp_strip_all_tags( $partner['name'] ),
			'version'     => isset( $partner['version'] ) && is_scalar( $partner['version'] ) ? sanitize_text_field( (string) $partner['version'] ) : '',
			'description' => isset( $partner['description'] ) && is_string( $partner['description'] ) ? wp_strip_all_tags( $partner['description'] ) : '',
			'image'       => $image,
			'url'         => ! empty( $partner['url'] ) && is_string( $partner['url'] ) ? esc_url_raw( $partner['url'] ) : '',
			'active'      => $this->is_partner_active( $path ),
		);
	}

	/**
	 * Whether a partner plugin is active on this site.
	 *
	 * @param string $plugin_path Plugin file relative to the plugins folder.
	 * @return bool
	 */
	private function is_partner_active( $plugin_path ) {
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		return is_plugin_active( $plugin_path );
	}

	/**
	 * The common use cases: the readme FAQ as parsed by the readme parser,
	 * one question / answer pair each. The answers are HTML (links,
	 * emphasis), sanitized here because the app prints them as markup.
	 *
	 * @return array<int, array{question: string, answer: string}>
	 */
	private function common_use_cases() {
		$use_cases = array();

		foreach ( $this->readme_parser->faq as $question => $answer ) {
			$use_cases[] = array(
				'question' => wp_strip_all_tags( (string) $question ),
				'answer'   => wp_kses_post( $answer ),
			);
		}

		return $use_cases;
	}

	public function redirect_to_list_or_dash() {
		if ( $this->is_dashboard() && ! isset( $_GET['post_type'] ) ) {
			$url_to_galleries = add_query_arg(
				array(
					'post_type' => 'modula-gallery',
				),
				admin_url( 'edit.php' )
			);
			wp_redirect( $url_to_galleries );
			die();
		}
	}
}
