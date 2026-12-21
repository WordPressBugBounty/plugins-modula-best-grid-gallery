<?php
/**
 * Versioned provider contributions collected once at native registration.
 *
 * Two protocols live side by side, per operation family (ADR 0062 part 7):
 * protocol 1 brings an executor for an operation whose definition Lite holds;
 * protocol 2 brings the definition with the executor, for an operation of a stub
 * family (one that declares `moved_feature`), whose definition left Lite.
 */
namespace Modula\V2\Abilities;

defined( 'ABSPATH' ) || exit;

final class Providers {
	/** Executor only. Released Pro providers send this constant back, so it never rises. */
	public const PROTOCOL = 1;

	/** Executor and definition, for the operations of a stub family. */
	public const DEFINITION_PROTOCOL = 2;

	/** What a protocol 2 definition may carry; registration keys such as permission_callback or meta stay Lite's. */
	private const DEFINITION_KEYS = array( 'label', 'description', 'input_schema', 'output_schema', 'annotations' );

	/**
	 * Optional recovery callables a protocol 2 operation may carry beside execute:
	 * recover( string $request, array $record ): array and can_recover( array $record ): bool.
	 */
	private const RECOVERY_KEYS = array( 'recover', 'can_recover' );

	/** @var array<int,array> */
	private static $direct = array();
	/** @var array<string,array>|null Null marks a registration context not yet collected. */
	private static $resolved = null;
	/** @var array<string,array> Lite's own definitions, read with the resolved table. */
	private static $own = array();
	/** @var array<string,array>|null Lite's definitions overlaid with the accepted protocol 2 ones. */
	private static $definitions = null;
	/** @var array<int,array> Bounded diagnostic projection, never callback or input data. */
	private static $rejected = array();
	/** @var array<string,string> Technical failures for known operations without an executor. */
	private static $unavailable = array();

	public static function contribute( array $contribution ): void {
		self::$direct[]    = $contribution;
		self::$resolved    = null;
		self::$definitions = null;
		self::$rejected    = array();
		self::$unavailable = array();
	}

	/**
	 * Every operation's definition: Lite's own, with the definition of each accepted protocol 2
	 * operation in place of its stub. Built once per registration context.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function definitions(): array {
		if ( null !== self::$definitions ) {
			return self::$definitions;
		}
		$resolved    = self::resolve();
		$definitions = self::$own;
		foreach ( $resolved as $name => $row ) {
			if ( null !== $row['definition'] ) {
				$definitions[ $name ] = array_replace( $definitions[ $name ], $row['definition'] );
			}
		}
		self::$definitions = $definitions;
		return $definitions;
	}

	/**
	 * Why an executor contribution's protocol does not fit the operation's family, or '' when it does.
	 * A stub family takes protocol 2 only; a family whose definitions Lite holds takes protocol 1 only.
	 */
	public static function protocol_refusal( int $protocol, bool $stub ): string {
		if ( $stub && self::PROTOCOL === $protocol ) {
			return 'definition_missing';
		}
		if ( ! $stub && self::DEFINITION_PROTOCOL === $protocol ) {
			return 'lite_owned';
		}
		return '';
	}

	/** Build one Lite explanation contribution without inspecting unvalidated claims. */
	public static function explanations( array $contributions, string $provider, array $names, callable $handler ): array {
		$operations = array();
		foreach ( $names as $name ) {
			$operations[ $name ] = array( 'execute' => $handler( $name ) );
		}
		$contributions[] = array(
			'provider'    => $provider,
			'protocol'    => self::PROTOCOL,
			'explanatory' => true,
			'operations'  => $operations,
		);
		return $contributions;
	}

	public static function rejected(): array {
		return self::$rejected;
	}

	public static function resolved(): array {
		return self::resolve();
	}

	public static function callbacks(): array {
		$out = array();
		foreach ( self::resolve() as $name => $row ) {
			$out[ $name ] = $row['execute'];
		}
		return $out;
	}

	/**
	 * The recovery callables of the operation's accepted protocol 2 contribution; null where it carries none.
	 *
	 * @return array{recover:?callable,can_recover:?callable}
	 */
	public static function recovery( string $name ): array {
		// Only a stub family takes protocol 2, so a held family's recovery never collects the contributions.
		if ( ! self::in_stub_family( $name ) ) {
			return self::no_recovery();
		}
		$row = self::resolve()[ $name ] ?? array();
		return array(
			'recover'     => $row['recover'] ?? null,
			'can_recover' => $row['can_recover'] ?? null,
		);
	}

	public static function provider_for( string $name ): string {
		return self::resolve()[ $name ]['provider'] ?? '';
	}

	public static function executable( string $name ): bool {
		$row = self::resolve()[ $name ] ?? null;
		return is_array( $row ) && ! $row['explanatory'] && Pro_Dependency::host_executor_ready( $name );
	}

	public static function unavailable_reason( string $name ): string {
		$row = self::resolve()[ $name ] ?? null;
		if ( is_array( $row ) && ! $row['explanatory'] ) {
			return '';
		}
		return self::$unavailable[ $name ] ?? '';
	}

	/** @return array<string,array{provider:string,execute:callable,explanatory:bool,definition:?array,recover:?callable,can_recover:?callable}> */
	private static function resolve(): array {
		if ( null !== self::$resolved ) {
			return self::$resolved;
		}
		self::$resolved = array();
		self::$own      = Contract::own_definitions();
		/** Each contribution declares provider, protocol, operations and optional explanatory status. */
		$contributions = apply_filters( 'modula_ability_provider_contributions', self::$direct );
		if ( ! is_array( $contributions ) ) {
			self::reject( array( 'reason' => 'invalid_contribution' ) );
			return self::$resolved;
		}
		$known     = self::$own;
		$fallbacks = array();
		foreach ( $contributions as $contribution ) {
			if ( ! self::valid_contribution( $contribution, $known ) ) {
				continue;
			}
			if ( true === ( $contribution['explanatory'] ?? false ) ) {
				$fallbacks[] = $contribution;
				continue;
			}
			self::select_operations( $contribution, $known );
		}
		foreach ( $fallbacks as $contribution ) {
			self::select_operations( $contribution, $known );
		}
		// A filter callback that read the definitions mid-collection cached them without Pro's.
		self::$definitions = null;
		return self::$resolved;
	}

	/** Validate the envelope before any of its operations can occupy the catalog. */
	private static function valid_contribution( $contribution, array $known ): bool {
		if ( ! is_array( $contribution ) ) {
			self::reject_contribution( $contribution, $known, 'invalid_contribution' );
			return false;
		}
		$valid_identity    = self::valid_identity( $contribution['provider'] ?? null );
		$valid_operations  = is_array( $contribution['operations'] ?? null );
		$valid_explanation = ! array_key_exists( 'explanatory', $contribution ) || is_bool( $contribution['explanatory'] );
		if ( ! $valid_identity || ! $valid_operations || ! $valid_explanation ) {
			self::reject_contribution( $contribution, $known, 'invalid_contribution' );
			return false;
		}
		$protocol = $contribution['protocol'] ?? null;
		if ( self::PROTOCOL !== $protocol && self::DEFINITION_PROTOCOL !== $protocol ) {
			self::reject_contribution( $contribution, $known, 'unsupported_protocol' );
			return false;
		}
		// Explanations are Lite's own and answer with its stub definitions.
		if ( self::DEFINITION_PROTOCOL === $protocol && true === ( $contribution['explanatory'] ?? false ) ) {
			self::reject_contribution( $contribution, $known, 'invalid_contribution' );
			return false;
		}
		return true;
	}

	private static function valid_identity( $provider ): bool {
		return is_string( $provider ) && 1 === preg_match( '/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/D', $provider );
	}

	private static function reject_contribution( $contribution, array $known, string $reason ): void {
		$diagnostic = array( 'reason' => $reason );
		$provider   = is_array( $contribution ) ? ( $contribution['provider'] ?? null ) : null;
		if ( self::valid_identity( $provider ) ) {
			$diagnostic['provider'] = $provider;
		}
		if ( is_array( $contribution ) && is_int( $contribution['protocol'] ?? null ) ) {
			$diagnostic['protocol'] = $contribution['protocol'];
		}
		self::reject( $diagnostic );
		$operations = is_array( $contribution ) && is_array( $contribution['operations'] ?? null ) ? $contribution['operations'] : array();
		foreach ( array_keys( $operations ) as $name ) {
			if ( isset( $known[ $name ] ) ) {
				self::$unavailable[ $name ] = $reason;
			}
		}
	}

	/** Accepted executors win first; explanations fill only the remaining known operations. */
	private static function select_operations( array $contribution, array $known ): void {
		$explanatory = true === ( $contribution['explanatory'] ?? false );
		foreach ( $contribution['operations'] as $name => $operation ) {
			$diagnostic = array(
				'provider'  => $contribution['provider'],
				'operation' => is_string( $name ) && isset( $known[ $name ] ) ? $name : '',
			);
			if ( ! is_string( $name ) || ! isset( $known[ $name ] ) || ! Integration::operation( $name ) ) {
				self::reject( $diagnostic + array( 'reason' => 'unknown_operation' ) );
				continue;
			}
			if ( ! is_array( $operation ) || ! self::accepts_input( $operation['execute'] ?? null ) ) {
				self::reject_operation( $name, $diagnostic, 'invalid_operation' );
				continue;
			}
			$refusal = $explanatory ? '' : self::protocol_refusal( $contribution['protocol'], self::in_stub_family( $name ) );
			if ( '' !== $refusal ) {
				self::reject_operation( $name, $diagnostic, $refusal );
				continue;
			}
			$carries_definition = self::DEFINITION_PROTOCOL === $contribution['protocol'];
			$definition         = $carries_definition ? self::definition( $name, $operation['definition'] ?? null ) : null;
			if ( $carries_definition && null === $definition ) {
				self::reject_operation( $name, $diagnostic, 'invalid_definition' );
				continue;
			}
			$recovery = $carries_definition ? self::recovery_callables( $operation ) : self::no_recovery();
			if ( null === $recovery ) {
				self::reject_operation( $name, $diagnostic, 'invalid_operation' );
				continue;
			}
			if ( ! $explanatory && ! Pro_Dependency::host_executor_ready( $name ) ) {
				self::reject_operation( $name, $diagnostic, 'executor_unavailable' );
				continue;
			}
			if ( isset( self::$resolved[ $name ] ) ) {
				self::reject_duplicate( $name, $diagnostic, $explanatory );
				continue;
			}
			self::$resolved[ $name ] = array(
				'provider'    => $contribution['provider'],
				'execute'     => $operation['execute'],
				'explanatory' => $explanatory,
				'definition'  => $definition,
			) + $recovery;
		}
	}

	/**
	 * A protocol 2 operation's recovery callables, null for each it does not carry;
	 * null altogether when one it carries is not callable.
	 *
	 * @param array<string,mixed> $operation Contributed operation.
	 * @return array{recover:?callable,can_recover:?callable}|null
	 */
	private static function recovery_callables( array $operation ): ?array {
		$recovery = self::no_recovery();
		foreach ( self::RECOVERY_KEYS as $key ) {
			if ( ! array_key_exists( $key, $operation ) ) {
				continue;
			}
			if ( ! is_callable( $operation[ $key ] ) ) {
				return null;
			}
			$recovery[ $key ] = $operation[ $key ];
		}
		return $recovery;
	}

	/** @return array{recover:null,can_recover:null} */
	private static function no_recovery(): array {
		return array_fill_keys( self::RECOVERY_KEYS, null );
	}

	/** Whether the operation's family declared a moved feature, so its definition comes from Pro. */
	private static function in_stub_family( string $name ): bool {
		$moved_feature = Integration::operation( $name )['moved_feature'] ?? '';
		return '' !== $moved_feature;
	}

	/**
	 * A protocol 2 definition reduced to what Lite registers, or null when it is malformed.
	 * Annotations must agree with the family's own classification, which stays the one used.
	 *
	 * @param mixed $definition Contributed definition.
	 * @return array<string,mixed>|null
	 */
	private static function definition( string $name, $definition ): ?array {
		if ( ! is_array( $definition ) || array_diff( array_keys( $definition ), self::DEFINITION_KEYS ) || ! self::valid_schemas( $definition ) ) {
			return null;
		}
		$description = $definition['description'] ?? null;
		$label       = $definition['label'] ?? '';
		if ( ! is_string( $description ) || '' === trim( $description ) || ! is_string( $label ) ) {
			return null;
		}
		if ( array_key_exists( 'annotations', $definition ) && ! self::annotations_agree( $name, $definition['annotations'] ) ) {
			return null;
		}
		unset( $definition['annotations'] );
		return $definition;
	}

	/** @param array<string,mixed> $definition */
	private static function valid_schemas( array $definition ): bool {
		$input  = $definition['input_schema'] ?? null;
		$output = $definition['output_schema'] ?? null;
		return is_array( $input ) && 'object' === ( $input['type'] ?? null ) && is_array( $output ) && array() !== $output;
	}

	/** @param mixed $annotations */
	private static function annotations_agree( string $name, $annotations ): bool {
		if ( ! is_array( $annotations ) ) {
			return false;
		}
		// What Integration::register_abilities() registers for the operation.
		$own = array(
			'readonly'    => ! Contract::is_mutation( $name ),
			'destructive' => ! empty( Integration::operation( $name )['destructive'] ),
			'idempotent'  => true,
		);
		foreach ( $annotations as $key => $value ) {
			if ( ! is_string( $key ) || ! array_key_exists( $key, $own ) || $own[ $key ] !== $value ) {
				return false;
			}
		}
		return true;
	}

	/** Registration must not admit a callback that needs more arguments than WP_Ability supplies. */
	private static function accepts_input( $execute ): bool {
		if ( ! is_callable( $execute ) ) {
			return false;
		}
		$signature = new \ReflectionFunction( \Closure::fromCallable( $execute ) );
		if ( 1 < $signature->getNumberOfRequiredParameters() ) {
			return false;
		}
		$parameters = $signature->getParameters();
		if ( ! $parameters ) {
			return ! $signature->isInternal();
		}
		return ! $parameters[0]->isPassedByReference() && self::accepts_array_type( $parameters[0]->getType() );
	}

	/** Inputs are normalized object-schema arrays before WordPress calls an executor. */
	private static function accepts_array_type( $type ): bool {
		if ( null === $type ) {
			return true;
		}
		if ( $type instanceof \ReflectionNamedType ) {
			return in_array( $type->getName(), array( 'array', 'iterable', 'mixed' ), true );
		}
		if ( ! $type instanceof \ReflectionUnionType ) {
			return false;
		}
		foreach ( $type->getTypes() as $member ) {
			if ( self::accepts_array_type( $member ) ) {
				return true;
			}
		}
		return false;
	}

	private static function reject_operation( string $name, array $diagnostic, string $reason ): void {
		self::$unavailable[ $name ] = $reason;
		self::reject( $diagnostic + array( 'reason' => $reason ) );
	}

	private static function reject_duplicate( string $name, array $diagnostic, bool $explanatory ): void {
		if ( $explanatory ) {
			return;
		}
		self::reject(
			$diagnostic + array(
				'reason' => 'duplicate_operation',
				'kept'   => self::$resolved[ $name ]['provider'],
			)
		);
	}

	private static function reject( array $diagnostic ): void {
		if ( count( self::$rejected ) < 50 ) {
			self::$rejected[] = $diagnostic;
		}
	}
}
