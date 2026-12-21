<?php
/**
 * Provider map repository for ingested remote objects.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Interface Provider_Map_Repository
 */
interface Provider_Map_Repository {

	/**
	 * Every writer goes through the `storage` lock (Mutation_Lock).
	 *
	 * @param int   $attachment_id Attachment id.
	 * @param array $map           connection_id, bucket, key, provider; origin (Provider_Map: uploaded or
	 *                             adopted, adopted when missing; a save over the same object never makes
	 *                             an adopted map uploaded); optional files: local basename => uploaded
	 *                             basename for the files Destination_Key renamed (none when nothing was
	 *                             renamed), so the map alone tells where each file is; optional objects:
	 *                             every key the plugin put for the attachment (added to the ones a map
	 *                             of the same object already lists).
	 * @return array|\WP_Error Saved map as find_by_attachment() returns it; wpchill_folders_operation_busy
	 *                         when the lock is held elsewhere (nothing is written).
	 */
	public function save( $attachment_id, array $map );

	/**
	 * @param int $attachment_id Attachment id.
	 * @return array|null Map with attachment_id and origin (Provider_Map::read()).
	 */
	public function find_by_attachment( $attachment_id );

	/**
	 * @param string $connection_id Connection id.
	 * @param string $key           Remote object key.
	 * @return int|null Attachment id.
	 */
	public function find_attachment_id( $connection_id, $key );

	/**
	 * @param string   $connection_id Connection id.
	 * @param string[] $keys          Remote object keys.
	 * @return array<string, true> Keys mapped to an attachment that exists and is complete.
	 */
	public function ingested_keys( $connection_id, array $keys );

	/**
	 * @param string $connection_id Connection id.
	 * @return int Number of attachments mapped to the connection.
	 */
	public function count_for_connection( $connection_id );

	/**
	 * Every row of the reverse index, as stored (the consistency scan compares it with the maps).
	 *
	 * @return array<int, array{connection_id:string, key:string, attachment_id:int}>
	 */
	public function index_entries();

	/**
	 * Attachments that carry a provider map, whether or not the index lists them.
	 *
	 * @param int $after Only ids above this one.
	 * @param int $limit At most this many (0: no limit).
	 * @return int[] Ascending.
	 */
	public function mapped_attachment_ids( $after = 0, $limit = 0 );

	/**
	 * Drop the provider map for an attachment (un-ingest).
	 *
	 * @param int $attachment_id Attachment id.
	 * @return bool|\WP_Error True once the attachment has no map and no index entry (also when it had none);
	 *                        wpchill_folders_operation_busy when the lock is held (nothing is removed).
	 */
	public function delete( $attachment_id );

	/**
	 * Make the attachment's index entry match its map, as the map is now (a local clean-up, no bucket
	 * traffic). With a map, its entry is written; with none, the entries naming the attachment are
	 * dropped. The map itself is never written or removed, so a map another request writes or removes
	 * meanwhile stays as that request left it.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return true|\WP_Error wpchill_folders_operation_busy when the lock is held (nothing is changed).
	 */
	public function reindex( $attachment_id );

	/**
	 * Drop index entries whose attachment no longer exists (a local clean-up, no bucket traffic).
	 *
	 * @return int Entries dropped.
	 */
	public function drop_dead_entries();
}
