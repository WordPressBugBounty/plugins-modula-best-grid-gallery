<?php
/**
 * Transfers' operations, a stub family of the storage feature: storage moved to Pro
 * (paid-code-to-pro 29, ADR 0062 part 7). Pro executes them, sends their schemas and, with
 * protocol 2, their recovery; Lite keeps the rows, the explanation, the caller's admission and
 * the generic recovery of a request whose transfer it cannot read.
 */
namespace Modula\V2\Abilities;

defined( 'ABSPATH' ) || exit;
final class Transfers {
	public const LIBRARY = 'modula/start-library-offload';
	public const START   = 'modula/start-folder-transfer';
	public const READ    = 'modula/read-folder-transfer';
	public const CANCEL  = 'modula/cancel-folder-transfer';

	/** Outcome results Pro's executor sets (Contract::results() defines `transfer`). */
	private const RESULTS = array( 'transfer' );

	/** @return array<int,string> */
	public static function names(): array {
		return array( self::START, self::LIBRARY, self::READ, self::CANCEL ); }

	/**
	 * The operations Pro supplies: all of them.
	 *
	 * @return array<int,string>
	 */
	public static function premium(): array {
		return self::names();
	}

	public static function mutations(): array {
		return array( self::START, self::LIBRARY, self::CANCEL ); }

	public static function can_invoke( $input = array() ): bool {
		return Media_Folders::can_manage() || Integration::can_discover(); }
	public static function callbacks(): array {
		return Transfer_Explanation::callbacks_for( self::names() ); }

	/**
	 * Additional host requirements; inspection never initializes services. Pro's presence is the
	 * moved feature's handshake (the row's executor check), not a blocker here.
	 *
	 * @param string              $name     Operation name.
	 * @param array<string,mixed> $snapshot Feature snapshot (unused: the family asks the library only).
	 * @return array<int,array<string,mixed>>
	 */
	public static function blockers( string $name, array $snapshot ): array {
		if ( self::inspect_ready() ) {
			return array();
		}
		return array( Availability::blocker( 'dependency_unavailable', 'folders', 'configure_service', __( 'Restore the Folders library or complete its tables before using this operation.', 'modula-best-grid-gallery' ) ) );
	}

	public static function abilities(): array {
		return Operation_Table::from_callbacks(
			self::callbacks(),
			array(
				'permission'    => array( self::class, 'can_invoke' ),
				// Storage's discovery: media administration over the library Pro's storage reads.
				'available'     => array( Storage::class, 'available' ),
				'requires_pro'  => true,
				'blockers'      => array( self::class, 'blockers' ),
				// A stub family, whose executor check is the handshake.
				'moved_feature' => Storage::FEATURE,
				'dependency'    => 'folders',
			),
			array(
				self::START   => array( 'destructive' => true ),
				self::LIBRARY => array( 'destructive' => true ),
				self::CANCEL  => array( 'destructive' => true ),
			)
		);
	}

	/** Whether the folders library has what Pro's transfers read; the transfer state itself is Pro's. */
	public static function inspect_ready(): bool {
		return Folders_Dependency::available( 'usage' ); }

	/** The `transfer` result of an outcome; Contract::results() reads it. */
	public static function result_schema(): array {
		$props = array();
		foreach ( array( 'id', 'type', 'connection_id', 'status', 'code' ) as $key ) {
			$props[ $key ] = array( 'type' => 'string' ); }
		foreach ( array( 'processed', 'failed', 'uncertain', 'skipped', 'total', 'remaining', 'expires_at' ) as $key ) {
			$props[ $key ] = array( 'type' => 'integer' ); }
		$props['folder_id'] = array( 'type' => array( 'integer', 'null' ) );
		$props['locked']    = array( 'type' => 'boolean' );

		// The large file being moved, bytes done of its total (null when none is in progress).
		$props['progress'] = Contract::object(
			array(
				'attachment_id' => array( 'type' => 'integer' ),
				'done'          => array( 'type' => 'integer' ),
				'total'         => array( 'type' => 'integer' ),
			),
			array( 'attachment_id', 'done', 'total' )
		);
		// Nullable: Contract::object() builds a required object.
		$props['progress']['type'] = array( 'object', 'null' );

		$props['results'] = array(
			'type'  => 'array',
			'items' => Contract::object(
				array(
					'attachment_id' => array( 'type' => 'integer' ),
					'status'        => array( 'type' => 'string' ),
					'code'          => array( 'type' => 'string' ),
				),
				array( 'attachment_id', 'status', 'code' )
			),
		);
		return Contract::object( $props, array_keys( $props ) );
	}

	/**
	 * A stub per operation: Pro sends the schemas with protocol 2 (ADR 0062 part 7).
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function definitions(): array {
		$description = 'Explicit folder offload/onload or library offload with required scope=entire_library (all inherit attachments with a file path, including already mapped skips); library copies bytes only and preserves folder residence. No implicit selection expansion; revision from list-storage-connections. Offload requires connection_id; onload infers it and refuses connection_id. One site-wide queue shared with UI. Stable job_id, actor/current media permissions, per-item results, cancellation without rollback, terminal retention 30 days. A failed item is recorded and the rest continue (done with code members_failed); a folder takes its new residence only when its items are there. An interrupted item is resumed from what the earlier run recorded, never repeated blindly, and reported uncertain after 3 interrupted runs; a worker that stops is replaced within minutes. No credentials or raw provider errors.';
		$defs        = array();
		foreach ( array( self::LIBRARY, self::START, self::READ, self::CANCEL ) as $name ) {
			$defs[ $name ] = Contract::stub_definition( $name, str_replace( '-', ' ', substr( $name, 7 ) ), $description, self::RESULTS );
		}
		return $defs;
	}

	/**
	 * Whether the actor started the transfer and may still change each of its members. Lite holds
	 * no transfer state since storage left (paid-code-to-pro 29), so none can be confirmed; Pro's
	 * storage answers this for its own transfers.
	 *
	 * @param string $id Transfer id.
	 * @return bool
	 */
	public static function authorized( string $id ): bool {
		return false;
	}

	public static function can_recover( array $record ): bool {
		if ( ! Media_Folders::can_manage() ) {
			return false; }
		if ( empty( $record['job_id'] ) ) {
			return true; }
		// No member can be rechecked without the transfer state: only an unfinished request may be answered, and recover() answers it uncertain.
		return 'in_progress' === ( $record['status'] ?? '' );
	}

	/**
	 * An unfinished transfer request, answered when no protocol 2 recovery came with it (Pro away):
	 * its transfer cannot be read, so its admission is unconfirmed (maintainer, Q3, 2026-12-03).
	 *
	 * @param string              $request Request id.
	 * @param array<string,mixed> $record  Request record.
	 * @return array<string,mixed> Outcome.
	 */
	public static function recover( string $request, array $record ): array {
		if ( ! self::can_recover( $record ) ) {
			return Requests::outcome( $request, 'forbidden', 'current_permission_denied', '', $record['operation'] ); }
		return Requests::outcome( $request, 'uncertain', 'transfer_admission_unconfirmed', '', $record['operation'] );
	}
}
