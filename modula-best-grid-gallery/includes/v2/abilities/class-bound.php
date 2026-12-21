<?php
/**
 * Bound galleries' operations, a stub family: the bound gallery moved to Pro
 * (paid-code-to-pro 26, ADR 0062 part 7). Pro executes them and sends their
 * schemas; Lite keeps the rows, the explanation and the caller's admission,
 * over the bind record and the folders library it owns.
 */
namespace Modula\V2\Abilities;

use Modula\V2\Bind_Record;
use WPChill\Folders\Mutation_Lock;
use WPChill\Folders\Rest\Folders_Controller;
use WPChill\Folders\Rest\Memberships_Controller;
use WPChill\Folders\Storage\Storage_Records;

defined( 'ABSPATH' ) || exit;
final class Bound {
	public const SOURCE  = 'modula/read-bind-target';
	public const READ    = 'modula/read-bound-gallery';
	public const CREATE  = 'modula/create-bound-gallery';
	public const EXCLUDE = 'modula/update-bound-exclusions';

	/** The feature slug of the operations in Extension_Contract::features(). */
	public const FEATURE = 'bound-gallery';

	/** Outcome results Pro's executor sets; Contract::outcome() adds the target gallery too. */
	private const RESULTS = array( 'gallery' );

	public static function mutations(): array {
		return array( self::CREATE, self::EXCLUDE );
	}
	/** @return array<int,string> */
	public static function names(): array {
		return array( self::SOURCE, self::READ, self::CREATE, self::EXCLUDE );
	}
	/**
	 * The operations Pro supplies: all of them.
	 *
	 * @return array<int,string>
	 */
	public static function premium(): array {
		return self::names();
	}

	public static function can_invoke( $input = array() ): bool {
		return Media_Folders::can_manage() || Integration::can_discover();
	}
	/** Whether the folders library has what the operations call. */
	public static function services_ready(): bool {
		return class_exists( Mutation_Lock::class ) && Folders_Dependency::available();
	}
	public static function callbacks(): array {
		return Bound_Explanation::callbacks_for( self::names() );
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
		if ( self::services_ready() ) {
			return array();
		}
		return array( Availability::blocker( 'dependency_unavailable', 'folders', 'configure_service', __( 'Restore the Folders library or complete its tables before using this operation.', 'modula-best-grid-gallery' ) ) );
	}

	public static function abilities(): array {
		return Operation_Table::from_callbacks(
			self::callbacks(),
			array(
				'permission'    => array( self::class, 'can_invoke' ),
				// Services are explained by blockers(); discovery still hides gallery-only editors.
				'available'     => array( Media_Folders::class, 'can_manage' ),
				'requires_pro'  => true,
				'blockers'      => array( self::class, 'blockers' ),
				// A stub family, whose executor check is the handshake.
				'moved_feature' => self::FEATURE,
				'dependency'    => 'folders',
			)
		);
	}

	/**
	 * A stub per operation: Pro sends the schemas with protocol 2 (ADR 0062 part 7).
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function definitions(): array {
		$description = 'Compatible Pro bound galleries. Direct source only, at most 1000 entries. Media folder target requires folder_id; remote_prefix requires connection_id and non-root trailing-slash prefix. Pure source/gallery reads never ingest. Explicit creation ingests missing direct remote images and requires draft/publish intent. Hide/restore 1–100 source image IDs preserves all gallery-local rows, layout, media text and bytes. Source-aware revisions include organizer membership, provider mapping and live prefix listing. No rebinding or unbinding. Thirty-day recovery; inaccessible source/media refused.';
		$defs        = array();
		foreach ( self::names() as $name ) {
			$defs[ $name ] = Contract::stub_definition( $name, str_replace( '-', ' ', substr( $name, 7 ) ), $description, self::RESULTS );
		}
		return $defs;
	}

	/**
	 * A bound gallery's bind target, for a gallery the caller may read.
	 *
	 * @param int $id Gallery post ID.
	 * @return array<string,mixed>
	 */
	public static function target( int $id ): array {
		if ( ! Integration::can_read_post( $id ) || ! Bind_Record::exists( $id ) || 'trash' === get_post_status( $id ) ) {
			throw new \DomainException( 'unsupported_target' );
		}
		$target = Bind_Record::target( $id );
		if ( null === $target ) {
			throw new \DomainException( 'source_unavailable' );
		}
		return $target;
	}

	/**
	 * Recovery of a retained outcome: current media administration, the gallery, and the source
	 * it named, as admission checks them. Absent Pro does not hide an authorized result.
	 *
	 * @param array<string,mixed> $record Retained request record.
	 * @return bool
	 */
	public static function can_recover( array $record ): bool {
		if ( ! Media_Folders::can_manage() || ! self::services_ready() ) {
			return false;
		}
		$operation = isset( $record['operation'] ) && is_string( $record['operation'] ) ? $record['operation'] : '';
		if ( self::CREATE === $operation && ! Creation::can_create( self::publication_status( $record ) ) ) {
			return false;
		}
		$target_id = isset( $record['target'] ) ? (int) $record['target'] : 0;
		if ( $target_id && ! Integration::can_read_post( $target_id ) ) {
			return false;
		}
		if ( ! isset( $record['bind_target'] ) || ! is_array( $record['bind_target'] ) ) {
			return false;
		}
		// A remote prefix's images, member cap and source revision can be checked again only by listing the
		// bucket, which is Pro's storage: Lite refuses that recovery rather than half-check it (maintainer,
		// 2026-12-03, ticket 26's open question, option b).
		if ( isset( $record['bind_target']['connection_id'] ) && ! isset( $record['bind_target']['folder_id'] ) ) {
			return false;
		}
		return self::source_attempt_allowed( array( 'target' => $record['bind_target'] ) );
	}
	/**
	 * Commercial blockers only after gallery and source admission. Unauthorized calls do not receive an upgrade remedy.
	 *
	 * @param array<string,mixed> $input
	 * @return array<int,array<string,mixed>>
	 */
	public static function explain_blockers( string $name, array $input ): array {
		if ( ! self::actor_admitted( $name, $input ) ) {
			return array( self::permission_blocker() );
		}
		return Availability::blockers( $name );
	}
	/**
	 * @param array<string,mixed> $input
	 */
	private static function actor_admitted( string $name, array $input ): bool {
		$services_ready = self::services_ready();
		$actor_allowed  = Media_Folders::can_manage() || ( ! $services_ready && Integration::can_discover() && current_user_can( 'upload_files' ) );
		if ( ! $actor_allowed ) {
			return false;
		}
		if ( self::CREATE === $name && ! Creation::can_create( self::publication_status( $input ) ) ) {
			return false;
		}
		if ( self::CREATE === $name || self::SOURCE === $name ) {
			return ! $services_ready || self::source_attempt_allowed( $input );
		}
		$id = isset( $input['id'] ) ? (int) $input['id'] : 0;
		if ( $id < 1 || ! Integration::can_read_post( $id ) ) {
			return false;
		}
		if ( self::EXCLUDE === $name && ! Update::can_update( $id ) ) {
			return false;
		}
		return ! $services_ready || self::saved_target_allowed( $id );
	}
	/**
	 * @param array<string,mixed> $record
	 */
	private static function publication_status( array $record ): string {
		if ( isset( $record['publication'] ) && is_string( $record['publication'] ) ) {
			return $record['publication'];
		}
		if ( isset( $record['status'] ) && is_string( $record['status'] ) ) {
			return $record['status'];
		}
		return '';
	}
	/**
	 * @param array<string,mixed> $input
	 */
	private static function source_attempt_allowed( array $input ): bool {
		$target = isset( $input['target'] ) && is_array( $input['target'] ) ? $input['target'] : array();
		$type   = isset( $target['type'] ) && is_string( $target['type'] ) ? $target['type'] : '';
		if ( Bind_Record::TYPE_MEDIA_FOLDER === $type ) {
			return self::folder_attempt_allowed( $target );
		}
		if ( Bind_Record::TYPE_REMOTE_PREFIX === $type ) {
			return self::prefix_attempt_allowed( $target );
		}
		return false;
	}
	/**
	 * @param array<string,mixed> $target
	 */
	private static function folder_attempt_allowed( array $target ): bool {
		$folder_id = isset( $target['folder_id'] ) ? (int) $target['folder_id'] : 0;
		if ( $folder_id < 1 || isset( $target['connection_id'] ) || isset( $target['prefix'] ) || ! class_exists( Folders_Controller::class ) ) {
			return false;
		}
		if ( ! Folders_Controller::service()->find( $folder_id ) ) {
			return false;
		}
		return Creation::can_use_attachments( self::folder_attachment_ids( $folder_id ) );
	}
	/**
	 * The attachments filed directly in a media folder (not its subfolders).
	 *
	 * @param int $folder_id Media folder ID.
	 * @return array<int,int>
	 */
	private static function folder_attachment_ids( int $folder_id ): array {
		$members = Memberships_Controller::service()->object_ids_in_folders( array( $folder_id ), 'attachment' );
		return array_values( array_map( 'intval', $members[ $folder_id ] ?? array() ) );
	}
	/**
	 * Local connection lookup only, through the library's kept reader of saved connections (no credential;
	 * storage itself is Pro's). Prefix listing stays on the open gate so a blocked call does not touch the provider.
	 *
	 * @param array<string,mixed> $target
	 */
	private static function prefix_attempt_allowed( array $target ): bool {
		$connection_id = isset( $target['connection_id'] ) && is_string( $target['connection_id'] ) ? $target['connection_id'] : '';
		if ( '' === $connection_id || isset( $target['folder_id'] ) || ! class_exists( Storage_Records::class ) ) {
			return false;
		}
		return null !== Storage_Records::connection_locations()->find( $connection_id );
	}
	private static function saved_target_allowed( int $id ): bool {
		try {
			$target = self::target( $id );
		} catch ( \DomainException $error ) {
			return false;
		}
		return self::source_attempt_allowed( array( 'target' => $target ) );
	}
	/** @return array<string,mixed> */
	private static function permission_blocker(): array {
		return array(
			'reason'  => 'permission_denied',
			'feature' => self::FEATURE,
			'remedy'  => array(
				'action'      => 'contact_administrator',
				'explanation' => __( 'Current gallery and source permissions are required. An upgrade does not grant this access.', 'modula-best-grid-gallery' ),
			),
		);
	}
}
