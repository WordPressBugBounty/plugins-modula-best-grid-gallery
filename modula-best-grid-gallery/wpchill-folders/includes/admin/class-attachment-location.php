<?php
/**
 * Media folder location field on attachment details (modal + edit screen).
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Admin;

use WPChill\Folders\Memberships\Wpdb_Membership_Repository;
use WPChill\Folders\Plugin;
use WPChill\Folders\Rest\Folders_Controller;
use WPChill\Folders\Rest\Memberships_Controller;
use WPChill\Folders\Usage\Usage_Service;

defined( 'ABSPATH' ) || exit;

/**
 * Class Attachment_Location
 */
final class Attachment_Location {

	const FIELD_ID = 'wpchill_folder_location';

	/**
	 * @return void
	 */
	public static function register_hooks() {
		if ( function_exists( 'add_filter' ) ) {
			add_filter( 'attachment_fields_to_edit', array( __CLASS__, 'fields_to_edit' ), 10, 2 );
			add_filter( 'attachment_fields_to_save', array( __CLASS__, 'fields_to_save' ), 10, 2 );
		}
	}

	/**
	 * @param array    $form_fields Existing fields.
	 * @param \WP_Post $post        Attachment post.
	 * @return array
	 */
	public static function fields_to_edit( $form_fields, $post ) {
		if ( ! is_array( $form_fields ) ) {
			$form_fields = array();
		}

		if ( ! self::current_user_can_manage() ) {
			return $form_fields;
		}

		$attachment_id = is_object( $post ) && isset( $post->ID ) ? (int) $post->ID : 0;
		if ( $attachment_id <= 0 ) {
			return $form_fields;
		}

		$current = ( new Wpdb_Membership_Repository() )->folder_for_object( $attachment_id, 'attachment' );
		$options = self::folder_options_html( $current );

		$form_fields[ self::FIELD_ID ] = array(
			'label' => __( 'Media folder', 'modula-best-grid-gallery' ),
			'input' => 'html',
			'html'  => sprintf(
				'<select name="attachments[%1$d][%2$s]" id="attachments-%1$d-%2$s" class="wpchill-folders-location">%3$s</select>',
				$attachment_id,
				esc_attr( self::FIELD_ID ),
				$options
			),
			'helps' => __( 'Which media folder this file belongs to. Unfiled means none.', 'modula-best-grid-gallery' ),
		);

		$usage_count = Usage_Service::service()->count( $attachment_id );
		$form_fields['wpchill_attachment_usage'] = array(
			'label' => __( 'Attachment usage', 'modula-best-grid-gallery' ),
			'input' => 'html',
			'html'  => sprintf(
				'<span class="wpchill-folders-usage-count">%s</span>',
				esc_html(
					sprintf(
						/* translators: %d: number of posts/pages using this attachment */
						_n( '%d place', '%d places', $usage_count, 'modula-best-grid-gallery' ),
						$usage_count
					)
				)
			),
			'helps' => __( 'Known references in posts and pages (content and featured images). Empty Trash will not permanently delete files that still have usage.', 'modula-best-grid-gallery' ),
		);

		return $form_fields;
	}

	/**
	 * @param array $post       Post data being saved.
	 * @param array $attachment Attachment fields from request.
	 * @return array
	 */
	public static function fields_to_save( $post, $attachment ) {
		if ( ! is_array( $post ) || ! isset( $post['ID'] ) ) {
			return $post;
		}

		if ( ! self::current_user_can_manage() ) {
			return $post;
		}

		if ( ! is_array( $attachment ) || ! array_key_exists( self::FIELD_ID, $attachment ) ) {
			return $post;
		}

		$attachment_id = (int) $post['ID'];
		$raw           = $attachment[ self::FIELD_ID ];
		self::apply_location( $attachment_id, $raw );

		return $post;
	}

	/**
	 * Apply media folder location for an attachment (Uncategorized when empty).
	 *
	 * @param int          $attachment_id Attachment id.
	 * @param string|int   $raw           Folder id or empty / uncategorized.
	 * @return array|\WP_Error|array{code:string,message:string}|null
	 */
	public static function apply_location( $attachment_id, $raw ) {
		$attachment_id = (int) $attachment_id;
		if ( $attachment_id <= 0 ) {
			return null;
		}

		$service = Memberships_Controller::service();
		$value   = is_string( $raw ) ? strtolower( trim( $raw ) ) : $raw;

		if ( '' === $value || null === $value || 'uncategorized' === $value || '0' === (string) $value ) {
			return $service->unassign(
				array(
					'object_id'   => $attachment_id,
					'object_type' => 'attachment',
				)
			);
		}

		$folder_id = (int) $value;
		if ( $folder_id <= 0 ) {
			return $service->unassign(
				array(
					'object_id'   => $attachment_id,
					'object_type' => 'attachment',
				)
			);
		}

		return $service->assign(
			array(
				'folder_id'   => $folder_id,
				'object_id'   => $attachment_id,
				'object_type' => 'attachment',
			)
		);
	}

	/**
	 * Flat select options for media folders (indented by depth).
	 *
	 * @param int|null $current Current folder id or null.
	 * @return string HTML option tags.
	 */
	public static function folder_options_html( $current ) {
		$current = null === $current ? null : (int) $current;
		$html    = sprintf(
			'<option value=""%s>%s</option>',
			null === $current ? ' selected="selected"' : '',
			esc_html__( 'Unfiled', 'modula-best-grid-gallery' )
		);

		$tree = Folders_Controller::service()->list_tree();
		$html .= self::options_from_tree( is_array( $tree ) ? $tree : array(), $current, 0 );
		return $html;
	}

	/**
	 * @param array[]  $nodes   Nested folder nodes.
	 * @param int|null $current Current folder id.
	 * @param int      $depth   Nesting depth.
	 * @return string
	 */
	private static function options_from_tree( array $nodes, $current, $depth ) {
		$html   = '';
		$prefix = $depth > 0 ? str_repeat( '&nbsp;&nbsp;', $depth ) : '';
		foreach ( $nodes as $node ) {
			if ( ! is_array( $node ) || ! isset( $node['id'] ) ) {
				continue;
			}
			$id       = (int) $node['id'];
			$name     = isset( $node['name'] ) ? (string) $node['name'] : '';
			$selected = ( null !== $current && $id === $current ) ? ' selected="selected"' : '';

			// The leading spaces indent the native select; the menu select drawn
			// over it in attachment details indents by data-depth.
			$html .= sprintf(
				'<option value="%1$d" data-depth="%2$d"%3$s>%4$s%5$s</option>',
				$id,
				$depth,
				$selected,
				$prefix,
				esc_html( $name )
			);
			if ( isset( $node['children'] ) && is_array( $node['children'] ) ) {
				$html .= self::options_from_tree( $node['children'], $current, $depth + 1 );
			}
		}
		return $html;
	}

	/**
	 * @return bool
	 */
	private static function current_user_can_manage() {
		$capability = 'upload_files';
		if ( Plugin::is_loaded() ) {
			$capability = Plugin::instance()->config()->capability();
		}
		if ( function_exists( 'current_user_can' ) ) {
			return current_user_can( $capability );
		}
		return true;
	}
}
