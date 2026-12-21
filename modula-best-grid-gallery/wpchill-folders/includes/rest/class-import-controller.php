<?php
/**
 * REST: desktop folder plan + Folders importers.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Rest;

use WPChill\Folders\Folders\Folder_Service;
use WPChill\Folders\Folders\Wpdb_Folder_Repository;
use WPChill\Folders\Import\Desktop_Import_Service;
use WPChill\Folders\Import\Desktop_Tree_Planner;
use WPChill\Folders\Import\Filebird_Folders_Importer;
use WPChill\Folders\Import\Folders_Import_Service;
use WPChill\Folders\Import\Happyfiles_Folders_Importer;
use WPChill\Folders\Import\Rml_Folders_Importer;
use WPChill\Folders\Import\Wp_Importer_Term_Reader;
use WPChill\Folders\Import\Wpdb_Importer_Table_Reader;
use WPChill\Folders\Memberships\Membership_Service;
use WPChill\Folders\Memberships\Wpdb_Membership_Repository;

defined( 'ABSPATH' ) || exit;

/**
 * Class Import_Controller
 */
final class Import_Controller {

	/**
	 * @var Folders_Import_Service|null
	 */
	private static $importers = null;

	/**
	 * @var Desktop_Import_Service|null
	 */
	private static $desktop = null;

	/**
	 * @return void
	 */
	public static function register_routes() {
		if ( ! function_exists( 'register_rest_route' ) ) {
			return;
		}

		$namespace = WPCHILL_FOLDERS_REST_NAMESPACE;

		register_rest_route(
			$namespace,
			'/import/desktop-plan',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'desktop_plan' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
					'args'                => array(
						'paths'     => array(
							'required' => true,
							'type'     => 'array',
						),
						'parent_id' => array(
							'required'          => false,
							'type'              => 'integer',
							'sanitize_callback' => 'absint',
						),
					),
				),
			)
		);

		register_rest_route(
			$namespace,
			'/importers',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'list_importers' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
			)
		);

		register_rest_route(
			$namespace,
			'/importers/(?P<id>[a-z0-9_-]+)/preview',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'preview' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
			)
		);

		register_rest_route(
			$namespace,
			'/importers/(?P<id>[a-z0-9_-]+)/apply',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'apply' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
			)
		);
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function desktop_plan( $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = array();
		}

		$paths = isset( $params['paths'] ) && is_array( $params['paths'] ) ? $params['paths'] : array();
		$paths = array_map( 'strval', $paths );

		$plan = Desktop_Tree_Planner::plan( $paths );
		if ( empty( $plan['folders'] ) && empty( $plan['files'] ) ) {
			return new \WP_Error(
				'wpchill_folders_desktop_empty',
				'No folder structure found in the dropped files.',
				array( 'status' => 400 )
			);
		}

		$root_parent = isset( $params['parent_id'] ) ? (int) $params['parent_id'] : null;
		if ( 0 === $root_parent ) {
			$root_parent = null;
		}

		$result = self::desktop()->apply_folder_plan( $plan, $root_parent );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		$files = array();
		foreach ( $plan['files'] as $file ) {
			$folder_path = (string) $file['folder_path'];
			$files[]     = array(
				'relative_path' => (string) $file['relative_path'],
				'filename'      => (string) $file['filename'],
				'folder_id'     => Desktop_Import_Service::folder_id_for_file( $result['path_map'], $folder_path ),
			);
		}

		return rest_ensure_response(
			array(
				'path_map' => $result['path_map'],
				'created'  => (int) $result['created'],
				'files'    => $files,
			)
		);
	}

	/**
	 * @return \WP_REST_Response
	 */
	public static function list_importers() {
		return rest_ensure_response( self::importers()->list_importers() );
	}

	/**
	 * The Folders importers' labels by id (no source data read).
	 *
	 * @return array<string, string>
	 */
	public static function importer_labels() {
		return self::importers()->labels();
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function preview( $request ) {
		$result = self::importers()->preview( (string) $request['id'] );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		return rest_ensure_response( $result );
	}

	/**
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function apply( $request ) {
		$result = self::importers()->apply( (string) $request['id'] );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		return rest_ensure_response( $result );
	}

	/**
	 * @return bool
	 */
	public static function can_manage() {
		$cap = 'upload_files';
		if ( class_exists( '\WPChill\Folders\Plugin' ) && \WPChill\Folders\Plugin::is_loaded() ) {
			$cap = \WPChill\Folders\Plugin::instance()->config()->capability();
		}
		return function_exists( 'current_user_can' ) ? current_user_can( $cap ) : false;
	}

	/**
	 * @return Desktop_Import_Service
	 */
	private static function desktop() {
		if ( null === self::$desktop ) {
			self::$desktop = new Desktop_Import_Service(
				new Folder_Service( new Wpdb_Folder_Repository() )
			);
		}
		return self::$desktop;
	}

	/**
	 * @return Folders_Import_Service
	 */
	private static function importers() {
		if ( null === self::$importers ) {
			$tables = new Wpdb_Importer_Table_Reader();
			$terms  = new Wp_Importer_Term_Reader();
			$folders_repo     = new Wpdb_Folder_Repository();
			$memberships_repo = new Wpdb_Membership_Repository();
			$folder_service   = new Folder_Service( $folders_repo, $memberships_repo );
			$memberships      = new Membership_Service(
				$memberships_repo,
				$folders_repo,
				Folder_Scopes::providers()
			);
			self::$importers  = new Folders_Import_Service(
				array(
					new Filebird_Folders_Importer( $tables ),
					new Happyfiles_Folders_Importer( $terms ),
					new Rml_Folders_Importer( $tables ),
				),
				$folder_service,
				$memberships
			);
		}
		return self::$importers;
	}
}
