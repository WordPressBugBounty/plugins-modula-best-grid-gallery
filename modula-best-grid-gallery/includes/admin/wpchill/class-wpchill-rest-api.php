<?php

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

//phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedClassFound
class WPChill_Rest_Api {
	protected $namespace = 'wpchill/v1';

	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}

	public function register_routes() {
		register_rest_route(
			$this->namespace,
			'/notifications',
			array(
				'methods'             => 'GET',
				'callback'            => array( $this, 'get_notifications' ),
				'permission_callback' => array( $this, '_permissions_check' ),
			)
		);

		register_rest_route(
			$this->namespace,
			'/notifications',
			array(
				'methods'             => 'DELETE',
				'callback'            => array( $this, 'delete_notifications' ),
				'permission_callback' => array( $this, '_permissions_check' ),
			)
		);

		// Keys are stored as given, and some carry free text (Image Proofing's
		// `selection-notice-<gallery>-<visitor name>` has spaces), so any one
		// path segment is accepted; the key must reach clear_notification()
		// unchanged to match the stored option.
		register_rest_route(
			$this->namespace,
			'/notifications/(?P<id>[^/]+)',
			array(
				'methods'             => 'DELETE',
				'callback'            => array( $this, 'delete_notification' ),
				'permission_callback' => array( $this, '_permissions_check' ),
			)
		);

		do_action( 'modula_rest_api_register_routes', $this );
	}

	public function delete_notifications() {
		$manager = WPChill_Notifications::get_instance();
		$manager->clear_notifications();
		return rest_ensure_response( true );
	}

	public function delete_notification( $request ) {
		$manager         = WPChill_Notifications::get_instance();
		$body            = $request->get_json_params();
		$notification_id = $request->get_param( 'id' );

		if ( ! $notification_id ) {
			return rest_ensure_response( false );
		}

		$permanent = isset( $body['permanent'] ) ? $body['permanent'] : false;
		$manager->clear_notification( $notification_id, $permanent );
		return rest_ensure_response( true );
	}

	public function get_notifications() {
		$manager       = WPChill_Notifications::get_instance();
		$notifications = $manager->get_notifications();

		$is_empty = array_reduce(
			$notifications,
			function ( $carry, $item ) {
				return $carry && empty( $item );
			},
			true
		);

		return rest_ensure_response( $is_empty ? array() : $notifications );
	}

	public function _permissions_check() {
		return current_user_can( 'manage_options' );
	}
}
