<?php
/**
 * The source groups the free organizer lists, without their adapters.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

use WPChill\Folders\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * Class Source_Group_Summaries
 *
 * One list for every free reader (the Media Library and Folders workspace boot data, the media
 * modal's attachment query): the saved storage connections while a host supplies storage, read
 * from the kept Connection_Locations (an id and a bucket, never a credential), then the groups hosts
 * registered (ADR 0062 part 6). A connection id registered again as a group is listed once.
 *
 * The connections are listed here, not registered at boot, because they are read live: a
 * connection saved or removed in this request is seen.
 */
final class Source_Group_Summaries {

	/**
	 * @return array<int, array{id:string,label:string}>
	 */
	public static function all() {
		if ( ! Plugin::is_loaded() ) {
			return array();
		}

		$groups = array();
		if ( Plugin::storage_supplied() ) {
			foreach ( Storage_Records::connection_locations()->all() as $id => $location ) {
				$label         = '' === $location['bucket'] ? (string) $id : $location['bucket'];
				$groups[ $id ] = array(
					'id'    => (string) $id,
					'label' => $label,
				);
			}
		}
		foreach ( Plugin::instance()->source_groups()->summaries() as $group ) {
			if ( ! isset( $groups[ $group['id'] ] ) ) {
				$groups[ $group['id'] ] = $group;
			}
		}

		return array_values( $groups );
	}

	/**
	 * Whether a view is a source group's or a prefix under one (`{group}` or `{group}::{prefix}`):
	 * not a media folder, so the folder query does not apply to it.
	 *
	 * @param mixed $view Raw view.
	 * @return bool
	 */
	public static function owns_view( $view ) {
		if ( ! is_string( $view ) || '' === $view ) {
			return false;
		}
		foreach ( self::all() as $group ) {
			if ( $view === $group['id'] || 0 === strpos( $view, $group['id'] . '::' ) ) {
				return true;
			}
		}
		return false;
	}
}
