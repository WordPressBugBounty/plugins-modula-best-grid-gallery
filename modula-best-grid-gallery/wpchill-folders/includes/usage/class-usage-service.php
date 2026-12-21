<?php
/**
 * Attachment usage application service.
 *
 * Indexes post/page content and featured images. Guards permanent deletes
 * when known usage remains (Empty Trash).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Usage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Usage_Service
 */
final class Usage_Service {

	const CONTEXT_CONTENT  = 'content';
	const CONTEXT_FEATURED = 'featured';

	/**
	 * @var Usage_Repository
	 */
	private $usage;

	/**
	 * @param Usage_Repository $usage Usage store.
	 */
	public function __construct( Usage_Repository $usage ) {
		$this->usage = $usage;
	}

	/**
	 * @return Usage_Repository
	 */
	public function repository() {
		return $this->usage;
	}

	/**
	 * Extract attachment ids referenced in HTML / block markup.
	 *
	 * @param string $content Post content.
	 * @return int[]
	 */
	public function extract_attachment_ids_from_content( $content ) {
		$content = (string) $content;
		$ids     = array();

		if ( preg_match_all( '/"id"\s*:\s*(\d+)/', $content, $m ) ) {
			foreach ( $m[1] as $id ) {
				$ids[ (int) $id ] = true;
			}
		}
		if ( preg_match_all( '/\bwp-image-(\d+)\b/', $content, $m ) ) {
			foreach ( $m[1] as $id ) {
				$ids[ (int) $id ] = true;
			}
		}
		if ( preg_match_all( '/\bdata-id=["\']?(\d+)/', $content, $m ) ) {
			foreach ( $m[1] as $id ) {
				$ids[ (int) $id ] = true;
			}
		}

		$out = array_map( 'intval', array_keys( $ids ) );
		sort( $out );
		return $out;
	}

	/**
	 * Index a post or page. Other types are ignored.
	 *
	 * @param int   $post_id Post id.
	 * @param array $data    post_type, post_content, thumbnail_id.
	 * @return bool True when indexed.
	 */
	public function index_post( $post_id, array $data ) {
		$post_id   = (int) $post_id;
		$post_type = isset( $data['post_type'] ) ? (string) $data['post_type'] : '';

		if ( ! in_array( $post_type, array( 'post', 'page' ), true ) ) {
			return false;
		}

		$rows    = array();
		$content = isset( $data['post_content'] ) ? (string) $data['post_content'] : '';
		foreach ( $this->extract_attachment_ids_from_content( $content ) as $attachment_id ) {
			$rows[] = array(
				'attachment_id' => $attachment_id,
				'context'       => self::CONTEXT_CONTENT,
			);
		}

		$thumb = isset( $data['thumbnail_id'] ) ? (int) $data['thumbnail_id'] : 0;
		if ( $thumb > 0 ) {
			$rows[] = array(
				'attachment_id' => $thumb,
				'context'       => self::CONTEXT_FEATURED,
			);
		}

		$this->usage->replace_for_post( $post_id, $rows );
		return true;
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return int
	 */
	public function count( $attachment_id ) {
		return count( $this->usage->post_ids_for_attachment( (int) $attachment_id ) );
	}

	/**
	 * @param int $attachment_id Attachment id.
	 * @return array[]
	 */
	public function list_for_attachment( $attachment_id ) {
		return $this->usage->list_for_attachment( (int) $attachment_id );
	}

	/**
	 * REST/presenter payload.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return array{attachment_id:int,count:int,usages:array[]}
	 */
	public function payload( $attachment_id ) {
		$attachment_id = (int) $attachment_id;
		$usages        = $this->list_for_attachment( $attachment_id );
		return array(
			'attachment_id' => $attachment_id,
			'count'         => count( $this->usage->post_ids_for_attachment( $attachment_id ) ),
			'usages'        => $usages,
		);
	}

	/**
	 * `pre_delete_attachment` filter: block force-delete when usage remains.
	 *
	 * @param mixed  $check        Current filter value.
	 * @param object $post         Attachment post.
	 * @param bool   $force_delete Permanent delete.
	 * @return mixed
	 */
	public function filter_pre_delete_attachment( $check, $post, $force_delete ) {
		if ( null !== $check ) {
			return $check;
		}
		if ( ! $force_delete || ! is_object( $post ) || empty( $post->ID ) ) {
			return $check;
		}
		if ( $this->usage->has_usage( (int) $post->ID ) ) {
			if ( function_exists( 'set_transient' ) ) {
				set_transient(
					'wpchill_folders_usage_delete_blocked',
					array(
						'attachment_id' => (int) $post->ID,
						'count'         => $this->count( (int) $post->ID ),
					),
					60
				);
			}
			return false;
		}
		return $check;
	}

	/**
	 * Rewrite old attachment URLs inside indexed post contents.
	 *
	 * @param int    $attachment_id Attachment id.
	 * @param string $old_url       Previous URL.
	 * @param string $new_url       New URL.
	 * @param array  $contents      Map post_id => content (injectable for tests).
	 * @return array{updated:int,contents:array<int,string>}
	 */
	public function rewrite_attachment_urls( $attachment_id, $old_url, $new_url, array $contents ) {
		$attachment_id = (int) $attachment_id;
		$old_url       = (string) $old_url;
		$new_url       = (string) $new_url;
		$updated       = 0;
		$out           = $contents;

		if ( '' === $old_url || $old_url === $new_url ) {
			return array(
				'updated'  => 0,
				'contents' => $out,
			);
		}

		foreach ( $this->usage->post_ids_for_attachment( $attachment_id ) as $post_id ) {
			if ( ! isset( $contents[ $post_id ] ) ) {
				continue;
			}
			$before = (string) $contents[ $post_id ];
			$after  = str_replace( $old_url, $new_url, $before );
			if ( $after !== $before ) {
				$out[ $post_id ] = $after;
				++$updated;
			}
		}

		return array(
			'updated'  => $updated,
			'contents' => $out,
		);
	}

	/**
	 * Register WordPress hooks.
	 *
	 * @return void
	 */
	public static function register_hooks() {
		if ( ! function_exists( 'add_action' ) || ! function_exists( 'add_filter' ) ) {
			return;
		}

		add_action( 'save_post', array( __CLASS__, 'on_save_post' ), 20, 2 );
		add_action( 'deleted_post', array( __CLASS__, 'on_deleted_post' ) );
		add_filter( 'pre_delete_attachment', array( __CLASS__, 'on_pre_delete_attachment' ), 10, 3 );
		add_action( 'admin_notices', array( __CLASS__, 'maybe_admin_notice' ) );
	}

	/**
	 * Notice when Empty Trash skipped an in-use attachment.
	 *
	 * @return void
	 */
	public static function maybe_admin_notice() {
		if ( ! function_exists( 'get_transient' ) || ! function_exists( 'delete_transient' ) ) {
			return;
		}
		$blocked = get_transient( 'wpchill_folders_usage_delete_blocked' );
		if ( ! is_array( $blocked ) || empty( $blocked['attachment_id'] ) ) {
			return;
		}
		delete_transient( 'wpchill_folders_usage_delete_blocked' );
		$count = isset( $blocked['count'] ) ? (int) $blocked['count'] : 0;
		$msg   = sprintf(
			/* translators: 1: attachment id, 2: usage count */
			__( 'Attachment #%1$d was not permanently deleted because it is still used in %2$d place(s).', 'modula-best-grid-gallery' ),
			(int) $blocked['attachment_id'],
			$count
		);
		printf( '<div class="notice notice-warning is-dismissible"><p>%s</p></div>', esc_html( $msg ) );
	}

	/**
	 * @param int          $post_id Post id.
	 * @param \WP_Post|null $post   Post object.
	 * @return void
	 */
	public static function on_save_post( $post_id, $post = null ) {
		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}
		if ( function_exists( 'wp_is_post_revision' ) && wp_is_post_revision( $post_id ) ) {
			return;
		}

		if ( ! $post && function_exists( 'get_post' ) ) {
			$post = get_post( $post_id );
		}
		if ( ! $post ) {
			return;
		}

		$thumb = 0;
		if ( function_exists( 'get_post_thumbnail_id' ) ) {
			$thumb = (int) get_post_thumbnail_id( $post_id );
		}

		self::service()->index_post(
			(int) $post_id,
			array(
				'post_type'    => isset( $post->post_type ) ? (string) $post->post_type : '',
				'post_content' => isset( $post->post_content ) ? (string) $post->post_content : '',
				'thumbnail_id' => $thumb,
			)
		);
	}

	/**
	 * @param int $post_id Post id.
	 * @return void
	 */
	public static function on_deleted_post( $post_id ) {
		self::service()->repository()->replace_for_post( (int) $post_id, array() );
	}

	/**
	 * @param mixed    $check        Filter value.
	 * @param \WP_Post $post         Attachment.
	 * @param bool     $force_delete Force.
	 * @return mixed
	 */
	public static function on_pre_delete_attachment( $check, $post, $force_delete ) {
		return self::service()->filter_pre_delete_attachment( $check, $post, $force_delete );
	}

	/**
	 * @var Usage_Service|null
	 */
	private static $service = null;

	/**
	 * @return Usage_Service
	 */
	public static function service() {
		if ( null === self::$service ) {
			self::$service = new self( new Wpdb_Usage_Repository() );
		}
		return self::$service;
	}

	/**
	 * @param Usage_Service $service Override (tests).
	 * @return void
	 */
	public static function set_service( Usage_Service $service ) {
		self::$service = $service;
	}
}
