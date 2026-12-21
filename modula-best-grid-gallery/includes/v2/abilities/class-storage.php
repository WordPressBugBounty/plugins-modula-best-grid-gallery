<?php
/**
 * Storage's operations, a stub family: storage moved to Pro (paid-code-to-pro 29, ADR 0062
 * part 7). Pro executes them and sends their schemas; Lite keeps the rows, the explanation, the
 * caller's admission and the recovery of a retained outcome.
 */
namespace Modula\V2\Abilities;

use Modula\V2\Extension_Contract;

defined( 'ABSPATH' ) || exit;
final class Storage {
	public const LISTING  = 'modula/list-storage-connections';
	public const BROWSE   = 'modula/browse-storage';
	public const INGEST   = 'modula/ingest-storage-object';
	public const DELETE   = 'modula/delete-storage-object';
	public const UNINGEST = 'modula/uningest-storage-object';

	/** The feature slug of the storage and transfer operations in Extension_Contract::features(). */
	public const FEATURE = 'storage';

	/** Outcome results Pro's executor sets; delete shares the uningest schema (Contract::results() defines `storage`). */
	private const RESULTS = array( 'storage' );

	/** @return array<int,string> */
	public static function names(): array {
		return array_merge( array( self::LISTING, self::BROWSE ), self::mutations() );
	}

	/**
	 * The operations Pro supplies: all of them.
	 *
	 * @return array<int,string>
	 */
	public static function premium(): array {
		return self::names();
	}

	/** Whether Pro supplies storage: the moved feature's handshake. */
	public static function entitled(): bool {
		return Folders_Dependency::loaded() && Extension_Contract::pro_accepts( self::FEATURE );
	}

	public static function can_invoke( $input = array() ): bool {
		return Media_Folders::can_manage() || Integration::can_discover();
	}

	public static function mutations(): array {
		return array( self::INGEST, self::UNINGEST, self::DELETE );
	}

	/** Discovery: media administration over the library Pro's storage reads, while Pro supplies storage (as before the move). */
	public static function available(): bool {
		return Media_Folders::can_manage() && Folders_Dependency::available( 'usage' ) && self::entitled();
	}

	public static function callbacks(): array {
		return Storage_Explanation::callbacks_for( self::names() );
	}

	/**
	 * Additional host requirements; inspection never initializes services. Pro's presence is the
	 * moved feature's handshake (the row's executor check), not a blocker here.
	 *
	 * @param string              $name     Operation name.
	 * @param array<string,mixed> $snapshot Feature snapshot (unused: the family asks the library only).
	 * @return array<int,array<string,mixed>>
	 */
	public static function blockers( string $name, array $snapshot ): array {
		if ( Folders_Dependency::available( 'usage' ) ) {
			return array();
		}
		return array( Availability::blocker( 'dependency_unavailable', 'folders', 'configure_service', __( 'Restore the Folders library or complete its tables before using this operation.', 'modula-best-grid-gallery' ) ) );
	}

	public static function abilities(): array {
		return Operation_Table::from_callbacks(
			self::callbacks(),
			array(
				'permission'    => array( self::class, 'can_invoke' ),
				'available'     => array( self::class, 'available' ),
				'requires_pro'  => true,
				'blockers'      => array( self::class, 'blockers' ),
				// A stub family, whose executor check is the handshake.
				'moved_feature' => self::FEATURE,
				'dependency'    => 'folders',
			),
			array(
				self::UNINGEST => array( 'destructive' => true ),
				self::DELETE   => array( 'destructive' => true ),
			)
		);
	}

	/** The `storage` result of an outcome; Contract::results() reads it. */
	public static function result_schema(): array {
		return Contract::object(
			array(
				'attachment_id'  => array( 'type' => 'integer' ),
				'phase'          => array( 'type' => 'string' ),
				'representation' => array( 'type' => 'string' ),
				'mapping'        => array( 'type' => 'string' ),
				'remote_bytes'   => array( 'type' => 'string' ),
				'remote_deleted' => array(
					'type'    => 'integer',
					'minimum' => 0,
				),
				'remote_total'   => array(
					'type'    => 'integer',
					'minimum' => 0,
				),
			),
			array( 'attachment_id', 'phase', 'representation', 'mapping', 'remote_bytes' )
		);
	}

	/**
	 * A stub per operation: Pro sends the schemas with protocol 2 (ADR 0062 part 7).
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function definitions(): array {
		$description = 'Existing entitled storage only; current upload/organizer rights. Read-only connections expose id/name, never credentials, bucket, endpoint or signed URLs. Browse uses provider pagination, 1–100 entries, opaque next_cursor; errors are explicit. Reads never ingest or reconfigure. Ingest requires the current listing/browse organization revision and reuses an existing authorized mapping; no folder assignment. Uningest requires read-attachment revision plus listing/browse storage_revision, delete permission and no known usage; removes only the WordPress representation, preserving remote and local bytes. Active transfers refused. Mutations retain phases and IDs for 30 days; replay/uncertainty never repeats effects.';
		$delete      = 'Explicit guarded cloud delete of one ingested attachment and its original/generated remote objects. Requires exact connection_id/key, read-attachment revision, storage_revision, current read/edit/delete/upload/organizer permissions and no known usage or active transfer. Actual WordPress refusal occurs before any provider DELETE. Local files are preserved. Each failed or uncertain phase reports retained representation/mapping/remote state. Same request never repeats effects; recover for 30 days.';
		$defs        = array();
		foreach ( self::names() as $name ) {
			$label         = str_replace( array( 'modula/', '-' ), array( '', ' ' ), $name );
			$defs[ $name ] = Contract::stub_definition( $name, $label, self::DELETE === $name ? $delete : $description, self::RESULTS );
		}
		return $defs;
	}

	public static function can_recover( array $record ): bool {
		if ( ! Media_Folders::can_manage() ) {
			return false; }
		$id = (int) ( $record['storage']['attachment_id'] ?? $record['target'] );
		if ( ! $id ) {
			return true; }
		if ( get_post( $id ) ) {
			return Attachments::can_read( $id ) && ( ! in_array( $record['operation'], array( self::UNINGEST, self::DELETE ), true ) || current_user_can( 'delete_post', $id ) ); }
		if ( ! in_array( $record['operation'], array( self::UNINGEST, self::DELETE ), true ) || empty( $record['required_caps'] ) ) {
			return false; }
		foreach ( $record['required_caps'] as $cap ) {
			if ( ! current_user_can( $cap ) ) {
				return false; }
		}
		return true;
	}
}
