<?php

/**
 * Modula v2 REST: gallery settings and images (v2 format).
 * GET gallery settings v2 / images v2 with optional filter by group(s) or single key.
 * PUT/PATCH settings v2 (grouped body); sanitizes, saves modula_settings_v2, syncs flat modula-settings.
 *
 * @package Modula
 */

namespace Modula\V2\Rest;

defined( 'ABSPATH' ) || exit;

/**
 * Class Settings_Controller
 */
class Settings_Controller {


	const NAMESPACE = 'modula/v2';

	/**
	 * Register REST routes.
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
	}

	/**
	 * Register routes for gallery settings v2 and images v2.
	 */
	public static function register_routes() {
		$gallery_id_args = array(
			'id' => array(
				'required'          => true,
				'type'              => 'integer',
				'sanitize_callback' => 'absint',
				'validate_callback' => function ( $param ) {
					return $param > 0;
				},
			),
		);

		$read_args = array_merge(
			$gallery_id_args,
			array(
				'group'  => array(
					'required'          => false,
					'type'              => 'string',
					// Not sanitize_key(): it lowercases, and group names are camelCase (passwordProtect).
					'sanitize_callback' => 'sanitize_text_field',
					'description'       => __( 'Return only this group (e.g. lightbox, general).', 'modula-best-grid-gallery' ),
				),
				'groups' => array(
					'required'          => false,
					'type'              => 'string',
					'sanitize_callback' => 'sanitize_text_field',
					'description'       => __( 'Comma-separated group names. Return only these groups.', 'modula-best-grid-gallery' ),
				),
				'key'    => array(
					'required'          => false,
					'type'              => 'string',
					'sanitize_callback' => 'sanitize_text_field',
					'description'       => __( 'Return only this key: group.key (e.g. lightbox.keyboard).', 'modula-best-grid-gallery' ),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/gallery/(?P<id>\d+)/settings',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( __CLASS__, 'get_settings' ),
					'permission_callback' => array( __CLASS__, 'check_gallery_access' ),
					'args'                => $read_args,
				),
				array(
					'methods'             => array( 'PUT', 'PATCH' ),
					'callback'            => array( __CLASS__, 'update_settings' ),
					'permission_callback' => array( __CLASS__, 'check_gallery_edit' ),
					'args'                => $gallery_id_args,
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/gallery/(?P<id>\d+)/images',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'get_images' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_items_access' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
						'validate_callback' => function ( $param ) {
							return $param > 0;
						},
					),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/gallery/(?P<id>\d+)/bootstrap',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'get_bootstrap' ),
				'permission_callback' => array( __CLASS__, 'check_gallery_items_access' ),
				'args'                => array(
					'id'      => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
						'validate_callback' => function ( $param ) {
							return $param > 0;
						},
					),
					'align'   => array(
						'required'          => false,
						'type'              => 'string',
						'sanitize_callback' => 'sanitize_text_field',
						'description'       => __( 'Gallery alignment (shortcode align attribute).', 'modula-best-grid-gallery' ),
					),
					'context' => array(
						'required'          => false,
						'type'              => 'string',
						'enum'              => array( 'public', 'settings_editor' ),
						'default'           => 'public',
						'sanitize_callback' => 'sanitize_key',
						'description'       => __( 'Bootstrap shape: settings_editor = full grid for admin preview (requires edit access).', 'modula-best-grid-gallery' ),
					),
				),
			)
		);
		// The later-pages route (`/gallery/{id}/items`) is Pro's pagination's (paid-code-to-pro 37);
		// it asks check_gallery_items_access() and builds items with Lite's Shortcode.
	}

	/**
	 * Permission: allow read for published galleries or if user can edit.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return bool|\WP_Error
	 */
	public static function check_gallery_access( $request ) {
		$id   = (int) $request['id'];
		$post = get_post( $id );
		if ( ! $post || 'modula-gallery' !== $post->post_type ) {
			return new \WP_Error( 'rest_not_found', __( 'Gallery not found.', 'modula-best-grid-gallery' ), array( 'status' => 404 ) );
		}
		if ( 'publish' === $post->post_status ) {
			return true;
		}
		return current_user_can( 'edit_post', $id );
	}

	/**
	 * Permission for the routes that return a gallery's items: the gallery read rule, then the
	 * visitor gate of the page.
	 *
	 * The settings route stays on check_gallery_access() alone: it returns redacted display
	 * settings and no items.
	 *
	 * @param \WP_REST_Request|array $request Request (or its params).
	 * @return bool|\WP_Error
	 */
	public static function check_gallery_items_access( $request ) {
		$allowed = self::check_gallery_access( $request );
		if ( true !== $allowed ) {
			return $allowed;
		}
		if ( ! self::can_read_gallery_items( get_post( (int) $request['id'] ) ) ) {
			return new \WP_Error(
				'rest_gallery_password_required',
				__( 'This gallery is password protected.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}
		return true;
	}

	/**
	 * Whether the current request may read a gallery's items.
	 *
	 * An editor always may. Anyone else is refused while the gallery's password is required and
	 * the page withholds the gallery too. Pro's Password Protect stores the password in core's
	 * `post_password`; core's check reads the visitor's password cookie, which the visitor
	 * frontend's REST calls send. The page's gate is asked as well because a password outlives
	 * the code that enforces it (Pro deactivated, or no extension loaded on a lapsed licence):
	 * the page then shows the gallery, and its pagination must keep working.
	 *
	 * Extensions (Pro's username check) may refuse further through
	 * `modula_gallery_visitor_can_read_items`; they cannot lift the password.
	 *
	 * @param \WP_Post $gallery Gallery post.
	 * @return bool
	 */
	public static function can_read_gallery_items( $gallery ) {
		if ( current_user_can( 'edit_post', $gallery->ID ) ) {
			return true;
		}
		if ( post_password_required( $gallery ) && self::is_withheld_on_page( $gallery ) ) {
			return false;
		}
		/**
		 * Filter whether a reader who cannot edit the gallery may read its items.
		 *
		 * Not asked while the gallery's password is still required on a gated page.
		 *
		 * @param bool     $readable True.
		 * @param \WP_Post $gallery  Gallery post.
		 */
		return (bool) apply_filters( 'modula_gallery_visitor_can_read_items', true, $gallery );
	}

	/**
	 * Whether the gallery's page shows something else in its place: the shortcode's pre-output
	 * check, asked the way the shortcode asks it. The social share tags ask it too.
	 *
	 * @param \WP_Post $gallery Gallery post.
	 * @return bool
	 */
	public static function is_withheld_on_page( $gallery ) {
		$settings = get_post_meta( $gallery->ID, 'modula-settings', true );
		$settings = is_array( $settings ) ? $settings : array();
		return false !== apply_filters( 'modula_pre_output_filter_check', false, $settings, $gallery );
	}

	/**
	 * Permission: only users who can edit the gallery (PUT/PATCH settings).
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return bool|\WP_Error
	 */
	public static function check_gallery_edit( $request ) {
		$id   = (int) $request['id'];
		$post = get_post( $id );
		if ( ! $post || 'modula-gallery' !== $post->post_type ) {
			return new \WP_Error( 'rest_not_found', __( 'Gallery not found.', 'modula-best-grid-gallery' ), array( 'status' => 404 ) );
		}
		if ( ! current_user_can( 'edit_post', $id ) ) {
			return new \WP_Error(
				'rest_cannot_edit',
				__( 'Sorry, you are not allowed to edit this gallery.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}
		if ( ! \Modula\V2\Beta_Settings::is_beta_gallery( $id ) ) {
			return new \WP_Error(
				'rest_forbidden',
				__( 'The modern gallery editor is only available for Beta galleries.', 'modula-best-grid-gallery' ),
				array( 'status' => 403 )
			);
		}
		return true;
	}

	/**
	 * Grouped settings a reader who cannot edit the gallery never receives, as group => keys.
	 *
	 * A denylist, not an allowlist of what the visitor renderer reads: those reads are spread
	 * over the shared frontend and Pro's extensions, with no single list to derive one from.
	 * Every other grouped setting is a display option the visitor renderer may read.
	 */
	const PUBLIC_REDACTED_SETTINGS = array(
		// Pro checks both values server-side; visitors type them, so no public client needs either.
		'passwordProtect' => array( 'password', 'passwordProtectUsername' ),
		// Proofing notifications are sent from the server; no visitor code reads the address.
		'proofing'        => array( 'notificationEmail' ),
	);

	/**
	 * Lite's redacted settings plus the keys extensions add.
	 *
	 * An extension can only add: its keys are merged into Lite's, so it cannot lift them.
	 * Malformed entries (a group that is not a string, keys that are not a list of strings) are ignored.
	 *
	 * @return array<string, string[]> Group => keys.
	 */
	public static function public_redacted_settings() {
		/**
		 * Filter further grouped settings to withhold from readers who cannot edit the gallery.
		 *
		 * @param array<string, string[]> $extra Group => keys, empty by default.
		 */
		$extra = apply_filters( 'modula_v2_public_redacted_settings', array() );
		$rules = self::PUBLIC_REDACTED_SETTINGS;
		if ( ! is_array( $extra ) ) {
			return $rules;
		}
		foreach ( $extra as $group => $keys ) {
			if ( ! is_string( $group ) || ! is_array( $keys ) ) {
				continue;
			}
			$keys            = array_filter( $keys, 'is_string' );
			$existing        = isset( $rules[ $group ] ) ? $rules[ $group ] : array();
			$rules[ $group ] = array_values( array_unique( array_merge( $existing, $keys ) ) );
		}
		return $rules;
	}

	/**
	 * Strip the settings meant for editors before a read by someone who cannot edit the gallery.
	 *
	 * Used by the settings route, the page payload (shortcode JSON and bootstrap route) and
	 * Pro's album payload, so the name stays: Pro 3.0.19 and later call it. Only the
	 * credential rule: the gallery reads leave out settings nobody registered themselves
	 * (`Registry::registered_only()`, ADR 0062 part 1), because album settings are another
	 * document whose groups share names with the ones Lite presents for Pro (paid-code-to-pro 45).
	 *
	 * @param array<string, array<string, mixed>> $data Grouped v2 settings.
	 * @return array<string, array<string, mixed>>
	 */
	public static function redact_settings_for_public( array $data ) {
		foreach ( self::public_redacted_settings() as $group => $keys ) {
			if ( ! isset( $data[ $group ] ) || ! is_array( $data[ $group ] ) ) {
				continue;
			}
			$data[ $group ] = array_diff_key( $data[ $group ], array_flip( $keys ) );
		}
		return $data;
	}

	/**
	 * The same rule for flat `modula-settings` meta: each redacted grouped setting is removed under
	 * the flat key the field registry maps to it.
	 *
	 * Used by the `modulaSettings` field of the core gallery REST route, which serves the flat meta
	 * of any published gallery. A flat key the registry does not map is kept. Settings nobody
	 * registered are left out by the same reducer as the grouped read.
	 *
	 * @param array<string, mixed> $flat Flat settings.
	 * @return array<string, mixed>
	 */
	public static function redact_flat_settings_for_public( array $flat ) {
		$flat     = \Modula\V2\Settings\Registry::registered_only_flat( $flat );
		$rules    = self::public_redacted_settings();
		$redacted = array();
		foreach ( \Modula\V2\Settings\Field_Registry::get_flat_to_grouped_mapping() as $flat_key => $target ) {
			if ( isset( $rules[ $target['group'] ] ) && in_array( $target['key'], $rules[ $target['group'] ], true ) ) {
				$redacted[] = $flat_key;
			}
		}
		return array_diff_key( $flat, array_flip( $redacted ) );
	}

	/**
	 * GET gallery settings v2. Optional: group, groups, or key to filter.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function get_settings( $request ) {
		$id = (int) $request['id'];
		if ( current_user_can( 'edit_post', $id ) ) {
			\Modula\V2\Gallery_Post::repair_for_editor( $id );
		}
		$data = \Modula\V2\Meta_Sync::get_settings_v2( $id );
		/**
		 * Filter gallery settings v2 after load (e.g. Pro prefill for empty proofing fields).
		 *
		 * @param array<string, mixed> $data Grouped settings.
		 * @param int                  $id   Gallery post ID.
		 */
		$data = apply_filters( 'modula_v2_gallery_settings', $data, $id );
		if ( is_array( $data ) ) {
			\Modula\V2\Settings\Adapter::enrich_video_media_urls( $data );
		}
		if ( ! current_user_can( 'edit_post', $id ) ) {
			$data = self::redact_settings_for_public( \Modula\V2\Settings\Registry::registered_only( $data ) );
		}

		$key = $request->get_param( 'key' );
		if ( '' !== $key && is_string( $key ) ) {
			$parts = explode( '.', $key, 2 );
			if ( 2 === count( $parts ) ) {
				$group = $parts[0];
				$k     = $parts[1];
				if ( isset( $data[ $group ][ $k ] ) ) {
					return new \WP_REST_Response( array( 'value' => $data[ $group ][ $k ] ), 200 );
				}
				return new \WP_REST_Response( array( 'value' => null ), 200 );
			}
		}

		$group      = $request->get_param( 'group' );
		$groups     = $request->get_param( 'groups' );
		$group_str  = is_string( $group ) ? $group : '';
		$groups_str = is_string( $groups ) ? $groups : '';
		if ( '' !== $groups_str ) {
			$want = array_map( 'trim', array_filter( explode( ',', $groups_str ) ) );
		} elseif ( '' !== $group_str ) {
			$want = array( $group_str );
		} else {
			$want = null;
		}

		if ( null !== $want ) {
			$data = array_intersect_key( $data, array_flip( $want ) );
		}

		return new \WP_REST_Response( $data, 200 );
	}

	/**
	 * PUT/PATCH: save grouped settings v2. Body: JSON object { "groupName": { "camelKey": value, ... }, ... }.
	 * Merged onto existing v2 settings, then sanitized. Writes modula_settings_v2 and syncs flat modula-settings.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function update_settings( $request ) {
		$id = (int) $request['id'];

		$raw = $request->get_body();
		if ( '' === trim( (string) $raw ) ) {
			self::log_gallery_persist_failure( $id, 'rest_empty_request', 'gallery settings save rejected: empty body' );
			return new \WP_Error(
				'rest_empty_request',
				__( 'Request body must contain a JSON object of grouped settings.', 'modula-best-grid-gallery' ),
				array( 'status' => 400 )
			);
		}

		$incoming = $request->get_json_params();
		if ( ! is_array( $incoming ) ) {
			$decoded = json_decode( $raw, true );
			if ( JSON_ERROR_NONE !== json_last_error() || ! is_array( $decoded ) ) {
				self::log_gallery_persist_failure( $id, 'rest_invalid_json', 'gallery settings save rejected: invalid JSON' );
				return new \WP_Error(
					'rest_invalid_json',
					__( 'Invalid JSON body. Send a JSON object of settings groups.', 'modula-best-grid-gallery' ),
					array( 'status' => 400 )
				);
			}
			$incoming = $decoded;
		}

		$valid = \Modula\V2\Settings\Writer::validate_patch( $incoming );
		if ( is_wp_error( $valid ) ) {
			self::log_gallery_persist_failure( $id, $valid->get_error_code(), 'gallery settings save rejected: invalid grouped patch' );
			return $valid;
		}

		$title            = '';
		$incoming_preview = $request->get_json_params();
		if ( is_array( $incoming_preview ) && isset( $incoming_preview['postTitle'] ) && is_string( $incoming_preview['postTitle'] ) ) {
			$title = $incoming_preview['postTitle'];
		}

		$prepared = \Modula\V2\Gallery_Post::ensure_persistable( $id, $title );
		if ( is_wp_error( $prepared ) ) {
			self::log_gallery_persist_failure(
				$id,
				$prepared->get_error_code(),
				'gallery settings promote/prepare failed'
			);
			return $prepared;
		}
		$id = $prepared;

		$sanitized = \Modula\V2\Settings\Writer::patch( $id, $incoming );
		if ( is_wp_error( $sanitized ) ) {
			self::log_gallery_persist_failure( $id, $sanitized->get_error_code(), 'gallery settings save failed' );
			return $sanitized;
		}

		self::move_row_only_captions( $id );

		$response = array_merge(
			$sanitized,
			\Modula\V2\Gallery_Post::rest_response_meta( $id )
		);

		return new \WP_REST_Response( $response, 200 );
	}

	/**
	 * Move the gallery's row-only captions into their empty Media Library Caption (Beta only).
	 *
	 * A settings save does not touch the items, so without this a caption kept only on
	 * a row never reaches the Media Library. Skipped attachments do not fail the save.
	 *
	 * @param int $gallery_id Gallery post ID.
	 */
	private static function move_row_only_captions( $gallery_id ) {
		$rows = get_post_meta( $gallery_id, 'modula-images', true );
		if ( ! is_array( $rows ) || empty( $rows ) ) {
			return;
		}
		if ( ! class_exists( 'Modula_Gallery_Upload', false ) ) {
			// Admin-conditional loader skips this file on REST.
			require_once MODULA_PATH . 'includes/admin/helpers/class-modula-gallery-upload.php';
		}

		\Modula\V2\Legacy_Caption_Move::move_row_only_captions( $gallery_id, $rows, \Modula_Gallery_Upload::get_instance() );
	}

	/**
	 * GET gallery images v2.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public static function get_images( $request ) {
		$id   = (int) $request['id'];
		$data = \Modula\V2\Shortcode\Gallery_Pipeline::item_rows( \Modula\V2\Meta_Sync::get_images_v2( $id ), $id, array( 'reader' => 'settings' ) );
		return new \WP_REST_Response( $data, 200 );
	}

	/**
	 * GET full gallery bootstrap payload (grouped settings + processed items) matching shortcode JSON.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function get_bootstrap( $request ) {
		$id = (int) $request['id'];
		if ( current_user_can( 'edit_post', $id ) ) {
			\Modula\V2\Meta_Sync::ensure_settings_v2_from_flat( $id );
		}

		$align = $request->get_param( 'align' );
		$align = is_string( $align ) ? $align : '';

		$context = $request->get_param( 'context' );
		$context = is_string( $context ) ? sanitize_key( $context ) : 'public';
		if ( 'settings_editor' === $context && ! current_user_can( 'edit_post', $id ) ) {
			$context = 'public';
		}

		$shortcode = new \Modula\V2\Shortcode\Shortcode( false );
		$payload   = $shortcode->get_bootstrap_payload( $id, $align, $context );

		if ( null === $payload ) {
			\Modula_Debug_Log::log_failure(
				\Modula_Debug_Log::CHANNEL_SHORTCODE_BOOTSTRAP,
				'bootstrap payload unavailable',
				array(
					'gallery_id' => $id,
					'route'      => '/modula/v2/gallery/' . $id . '/bootstrap',
					'error_code' => 'rest_not_found',
				)
			);
			return new \WP_Error(
				'rest_not_found',
				__( 'Gallery not found.', 'modula-best-grid-gallery' ),
				array( 'status' => 404 )
			);
		}

		if ( 'settings_editor' === $context ) {
			// After an immediate action's write the editor adopts the stored gallery with this marker (ADR 0059).
			$payload['savedState'] = \Modula\V2\Gallery_Post::saved_state_marker( $id );
		}

		return new \WP_REST_Response( $payload, 200 );
	}

	/**
	 * Log a gallery.persist failure through Modula Debug Log.
	 *
	 * @param int    $gallery_id Gallery id.
	 * @param string $error_code Error code.
	 * @param string $message    Message.
	 * @return void
	 */
	private static function log_gallery_persist_failure( $gallery_id, $error_code, $message ) {
		\Modula_Debug_Log::log_failure(
			\Modula_Debug_Log::CHANNEL_GALLERY_PERSIST,
			$message,
			array(
				'gallery_id' => (int) $gallery_id,
				'route'      => '/modula/v2/gallery/' . (int) $gallery_id . '/settings',
				'error_code' => (string) $error_code,
			)
		);
	}
}
