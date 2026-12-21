<?php
/**
 * Proofing client read and retained-result authorization. Pro owns the read's effect.
 *
 * Creating a client user and adding the client role to a user are WordPress user administration;
 * a person does them in wp-admin, not an AI connection (wporg-guideline-notice 08).
 */
namespace Modula\V2\Abilities;

defined( 'ABSPATH' ) || exit;

final class Proofing_Clients {
	public const READ = 'modula/read-proofing-client';

	/** Retired user writes. Kept so retained outcomes stay recoverable; Pro 3.0.26 still names CREATE. */
	public const CREATE    = 'modula/create-proofing-client';
	public const ASSOCIATE = 'modula/associate-proofing-client';

	/** @return array<int,string> The catalog operations, which Pro's client executor also serves. */
	public static function names(): array {
		return array( self::READ );
	}

	/** @return array<int,string> Writes no longer in the catalog whose retained outcomes stay recoverable. */
	public static function retired(): array {
		return array( self::CREATE, self::ASSOCIATE );
	}

	/**
	 * Signature contract for the Pro client executor. Lite checks it without constructing Pro.
	 *
	 * @return array<string,array<string,int>>
	 */
	public static function executor_methods(): array {
		return array_fill_keys( self::names(), array( 'run' => 2 ) );
	}

	/**
	 * A disabled or incompatible Proofing package is already explained elsewhere.
	 * Only an enabled, contract-ready package must expose this executor.
	 */
	public static function executor_ready( string $name ): bool {
		return Proofing::service_executor_ready(
			$name,
			self::executor_methods(),
			'\Modula_Pro\Extensions\Image_Proofing\Abilities\Client_Executor'
		);
	}

	/** @return array<int,string> No live client write. Pro 3.0.26's Client_Executor still reads this list. */
	public static function mutations(): array {
		return array();
	}

	/** User administration. Commercial Proofing availability is a separate explanation. */
	public static function can_manage(): bool {
		return current_user_can( 'create_users' ) && current_user_can( 'list_users' );
	}

	/** @return array<string,callable> */
	public static function callbacks(): array {
		return Proofing_Explanation::callbacks_for( self::names() );
	}

	/** @return array<string,array<string,mixed>> */
	public static function abilities(): array {
		return Operation_Table::from_callbacks(
			self::callbacks(),
			array(
				'permission'     => array( self::class, 'can_manage' ),
				'available'      => array( Proofing::class, 'operation_ready' ),
				'executor_ready' => array( self::class, 'executor_ready' ),
				'features'       => array( 'modula-image-proofing' ),
			)
		);
	}

	/** @return array<string,mixed> */
	public static function result_schema(): array {
		return Contract::object(
			array(
				'id'           => array( 'type' => 'integer' ),
				'revision'     => Contract::revision_schema(),
				'created'      => array( 'type' => 'boolean' ),
				'associated'   => array( 'type' => 'boolean' ),
				'email_status' => array(
					'type' => 'string',
					'enum' => array( 'not_requested', 'succeeded', 'failed', 'uncertain' ),
				),
			),
			array( 'id', 'created', 'associated', 'email_status' )
		);
	}

	/** @return array<string,array<string,mixed>> */
	public static function definitions(): array {
		$id = array(
			'type'    => 'integer',
			'minimum' => 1,
		);
		return array(
			self::READ => array(
				'label'         => 'Read an accessible Proofing client',
				'description'   => 'Inspect whether one existing user is a Proofing client (has the modula_client role), for example before inviting them to a gallery. Accounts and roles are managed in wp-admin, not here. Requires create_users, list_users and edit_user rights. Returns only ID, current association and revision, never credentials or contact details. Requires the Image Proofing extension; Lite explains that requirement before reading the account.',
				'input_schema'  => Contract::object( array( 'user_id' => $id ), array( 'user_id' ) ),
				'output_schema' => Contract::admitting(
					Contract::object(
						array(
							'schema_version' => array( 'type' => 'string' ),
							'client'         => self::result_schema(),
						),
						array( 'schema_version', 'client' )
					)
				),
			),
		);
	}

	/**
	 * Retained inspection uses current user-administration rights. It does not require Pro or another account effect.
	 *
	 * @param array<string,mixed> $record Stored request record.
	 */
	public static function can_recover( array $record ): bool {
		if ( ! self::can_manage() ) {
			return false;
		}
		$operation = $record['operation'] ?? '';
		if ( self::CREATE === $operation && ! current_user_can( 'promote_users' ) ) {
			return false;
		}
		$id = (int) ( $record['client_id'] ?? 0 );
		if ( $id < 1 ) {
			return self::CREATE === $operation;
		}
		$user = get_userdata( $id );
		if ( ! $user instanceof \WP_User || ! current_user_can( 'edit_user', $id ) ) {
			return false;
		}
		if ( self::ASSOCIATE === $operation && ! current_user_can( 'promote_user', $id ) ) {
			return false;
		}
		return true;
	}

	/**
	 * User-management denial precedes a commercial remedy.
	 *
	 * @param array<string,mixed> $input
	 * @return array<int,array<string,mixed>>
	 */
	public static function explain_blockers( string $name, array $input ): array {
		if ( ! self::request_authorized( $name, $input ) ) {
			return array( self::permission_blocker() );
		}
		return Availability::blockers( $name );
	}

	/**
	 * @param array<string,mixed> $input
	 */
	private static function request_authorized( string $name, array $input ): bool {
		if ( ! in_array( $name, self::names(), true ) || ! self::can_manage() ) {
			return false;
		}
		$user_id = $input['user_id'] ?? null;
		return is_int( $user_id ) && $user_id > 0 && current_user_can( 'edit_user', $user_id );
	}

	/** @return array{reason:string,feature:string,remedy:array{action:string,explanation:string}} */
	private static function permission_blocker(): array {
		return array(
			'reason'  => 'permission_denied',
			'feature' => 'modula-image-proofing',
			'remedy'  => array(
				'action'      => 'contact_administrator',
				'explanation' => __( 'Current user-management permissions are required. An upgrade does not grant this access.', 'modula-best-grid-gallery' ),
			),
		);
	}
}
