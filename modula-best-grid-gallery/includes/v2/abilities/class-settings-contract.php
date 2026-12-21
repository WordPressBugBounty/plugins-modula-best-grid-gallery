<?php
/** Strict mutation schema derived from the editor's canonical constraints and gates. */
namespace Modula\V2\Abilities;

use Modula\V2\Settings\Registry;
use Modula\V2\Settings\Settings_Schema_Document;
defined( 'ABSPATH' ) || exit;
final class Settings_Contract {
	/**
	 * The shape of a setting nobody registered: its type is Pro's to define, so any JSON value is
	 * recognized and answered with the refusal. Object and array members stay open for the same reason.
	 */
	private const ANY_VALUE = array(
		'type'  => array( 'string', 'number', 'boolean', 'object', 'array' ),
		'items' => array( 'type' => array( 'string', 'number', 'boolean', 'object' ) ),
	);

	/** @var array<string,array> */
	private static $compiled = array();


	/** Currently writable subset. Preset contracts keep using this projection. */
	public static function schema( bool $album = false ): array {
		$compiled = self::compile( $album );
		$groups   = array();
		foreach ( $compiled['recognized']['properties'] as $group => $definition ) {
			$fields = array();
			foreach ( $definition['properties'] as $key => $shape ) {
				$rule = $compiled['rules'][ $group . '.' . $key ] ?? array();
				if ( ! empty( $rule['read_only'] ) || ! empty( $rule['unregistered'] ) ) {
					continue;
				}
				if ( ! empty( $rule['field'] ) && ! Field_Requirements::satisfied( $rule['field'] ) ) {
					continue;
				}
				if ( isset( $shape['enum'] ) && ( ! empty( $rule['values'] ) || ! empty( $rule['unregistered_values'] ) ) ) {
					$shape['enum'] = array_values(
						array_filter(
							$shape['enum'],
							static function ( $value ) use ( $rule ) {
								if ( self::is_unregistered( $rule, $value ) ) {
									return false;
								}
								return ! isset( $rule['values'][ $value ] ) || Field_Requirements::all_satisfied( $rule['values'][ $value ] );
							}
						)
					);
					if ( ! $shape['enum'] ) {
						continue;
					}
				}
				$fields[ $key ] = $shape;
			}
			if ( $fields ) {
				$groups[ $group ] = Contract::object( $fields ) + array( 'minProperties' => 1 );
			}
		}
		return Contract::object( $groups ) + array( 'minProperties' => 1 );
	}

	/** Full safe vocabulary, including known locked fields and values. */
	public static function recognized( bool $album = false ): array {
		return self::compile( $album )['recognized'];
	}

	/** Detect supplied authored fields from the owning document, including explicit reset. */
	public static function has_authored_settings( array $settings ): bool {
		$rules = self::compile( false )['rules'];
		foreach ( $settings as $group => $fields ) {
			if ( ! is_array( $fields ) ) {
				continue;
			}
			foreach ( $fields as $key => $value ) {
				if ( $rules[ $group . '.' . $key ]['authored'] ?? false ) {
					return true;
				}
			}
		}
		return false;
	}

	/**
	 * Prepare provider-owned setting values after protected feature admission.
	 * Authors are pure: common persistence remains in the gallery transaction.
	 *
	 * @return array|\WP_Error Prepared patch, or an explicit authoring failure.
	 */
	public static function prepare( int $id, array $settings ) {
		$rules = self::compile( false )['rules'];
		foreach ( $settings as $group => &$fields ) {
			foreach ( $fields as $key => &$value ) {
				$author = $rules[ $group . '.' . $key ]['author'] ?? null;
				if ( ! is_callable( $author ) ) {
					continue;
				}
				$value = call_user_func( $author, $id, $value );
				if ( is_wp_error( $value ) ) {
					return $value;
				}
			}
			unset( $value );
		}
		unset( $fields );
		return $settings;
	}

	/**
	 * Explicit requirements derived from the same document the editor reads.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function requirements( bool $album = false ): array {
		return self::compile( $album )['requirements'];
	}

	/**
	 * @return array{recognized:array,usable:array,requirements:array<int,array<string,mixed>>}
	 */
	public static function projection( bool $album = false ): array {
		return array(
			'recognized'   => self::recognized( $album ),
			'usable'       => self::schema( $album ),
			'requirements' => self::requirements( $album ),
		);
	}

	/**
	 * Structured blockers for requested locked fields or values. Unknown input is not given a feature explanation.
	 *
	 * @param array<string,mixed> $settings Requested settings patch.
	 * @return array<int,array<string,mixed>>
	 */
	public static function blockers( array $settings, bool $album = false ): array {
		$rules    = self::compile( $album )['rules'];
		$blockers = array();
		foreach ( $settings as $group => $fields ) {
			if ( ! is_string( $group ) || ! is_array( $fields ) ) {
				continue;
			}
			foreach ( $fields as $key => $value ) {
				$path = $group . '.' . $key;
				$rule = $rules[ $path ] ?? null;
				if ( ! is_array( $rule ) ) {
					continue;
				}
				$blockers = array_merge( $blockers, self::setting_blockers( $rule, $path, $value ) );
				$blockers = Field_Requirements::nested( $blockers, $path, $value );
			}
		}
		return self::unique( $blockers );
	}

	/**
	 * A gallery patch without the settings and values nobody registered. The writer's strict check
	 * knows only registered fields, so it reads this; blockers() refuses what was left out.
	 *
	 * @param array<string,mixed> $settings Requested settings patch.
	 * @return array<string,mixed>
	 */
	public static function registered_patch( array $settings ): array {
		$rules = self::compile( false )['rules'];
		foreach ( $settings as $group => $fields ) {
			if ( ! is_array( $fields ) ) {
				continue;
			}
			$settings[ $group ] = array_filter(
				$fields,
				static function ( $value, $key ) use ( $rules, $group ) {
					return ! self::is_unregistered( $rules[ $group . '.' . $key ] ?? array(), $value );
				},
				ARRAY_FILTER_USE_BOTH
			);
			if ( array() === $settings[ $group ] ) {
				unset( $settings[ $group ] );
			}
		}
		return $settings;
	}

	/**
	 * Combine feature admission and a recognized setting's unavailable write service.
	 *
	 * @param array<string,mixed> $rule Compiled field, value and write-availability metadata.
	 * @param mixed              $value Requested setting value.
	 * @return array<int,array<string,mixed>>
	 */
	private static function setting_blockers( array $rule, string $path, $value ): array {
		if ( self::is_unregistered( $rule, $value ) ) {
			return Availability::for_unregistered( $path, $value );
		}
		$requirements = Field_Requirements::for_requested_value( $rule, $value );
		$blockers     = self::requirement_blockers( $requirements, $path, $value );
		if ( $blockers || empty( $rule['read_only'] ) ) {
			return $blockers;
		}
		$blocker         = Availability::blocker( 'needs_service_update', $rule['field']['feature'] ?? 'gallery-settings', 'update_package', __( 'This setting is readable, but safe ability authoring is not available in this package. No requested changes were saved.', 'modula-best-grid-gallery' ) );
		$blocker['path'] = $path;
		return array( $blocker );
	}

	/**
	 * @param array<int,array{feature:string,scope:string}> $requirements Field and value restrictions.
	 * @param mixed                                      $value Requested field value.
	 * @return array<int,array<string,mixed>>
	 */
	private static function requirement_blockers( array $requirements, string $path, $value ): array {
		$blockers = array();
		foreach ( $requirements as $requirement ) {
			if ( Field_Requirements::satisfied( $requirement ) ) {
				continue;
			}
			$blockers = array_merge( $blockers, Availability::for_requirement( $requirement, $path, $value ) );
		}
		return $blockers;
	}

	/**
	 * @return array{recognized:array,rules:array<string,array>,requirements:array<int,array<string,mixed>>}
	 */
	private static function compile( bool $album ): array {
		$key = $album ? 'album' : 'gallery';
		if ( isset( self::$compiled[ $key ] ) ) {
			return self::$compiled[ $key ];
		}
		$schema  = $album ? \Modula_Pro\Extensions\Albums\V2\Registry::get_schema() : Registry::get_schema();
		$read    = Contract::settings_schema( $schema );
		$raw     = $album ? \Modula_Pro\Extensions\Albums\V2\Settings_Schema_Document::get_settings_tree_raw() : Settings_Schema_Document::get_settings_tree_raw();
		$authors = apply_filters( 'modula_ability_setting_authors', array() );
		$authors = is_array( $authors ) ? $authors : array();
		$by      = array();
		$rules   = array();
		$rows    = array();
		foreach ( $read['properties'] as $group => $definition ) {
			if ( self::is_dedicated_group( $group ) ) {
				continue;
			}
			$fields = array();
			foreach ( $definition['properties'] as $field => $shape ) {
				$source       = $schema[ $group ][ $field ];
				$presentation = $raw[ $group ][ $field ] ?? array();
				$shape        = self::constraints( $shape, $source );
				$field_rule   = Field_Requirements::for_field( $presentation );
				$value_rules  = Field_Requirements::for_values( $presentation );
				$path         = $group . '.' . $field;
				$authored     = ! empty( $presentation['abilityAuthor'] );
				$author       = $authored ? ( $authors[ $path ] ?? null ) : null;
				$read_only    = ! empty( $presentation['abilityReadOnly'] ) || ( $authored && ! is_callable( $author ) );
				if ( $read_only ) {
					$shape['readOnly'] = true;
				}
				$rules[ $path ] = array(
					'field'               => $field_rule,
					'values'              => $value_rules,
					'read_only'           => $read_only,
					'author'              => is_callable( $author ) ? $author : null,
					'authored'            => $authored,
					'unregistered'        => false,
					'unregistered_values' => array(),
				);
				if ( $field_rule || $value_rules || $read_only ) {
					$row = array( 'path' => $path );
					if ( $read_only ) {
						$row['writable'] = false;
					}
					if ( $field_rule ) {
						$row['feature'] = $field_rule['feature'];
						$row['scope']   = $field_rule['scope'];
					}
					if ( $value_rules ) {
						$row['values'] = self::value_requirement_rows( $value_rules );
					}
					$rows[ $path ] = $row;
				}
				$fields[ $field ] = $shape;
			}
			$by[ $group ] = $fields;
		}
		if ( ! $album ) {
			self::present_unregistered( $by, $rules, $rows, Registry::registered()->unregistered() );
		}
		$groups = array();
		foreach ( array_filter( $by ) as $group => $fields ) {
			$groups[ $group ] = Contract::object( $fields ) + array( 'minProperties' => 1 );
		}
		self::$compiled[ $key ] = array(
			'recognized'   => Contract::object( $groups ) + array( 'minProperties' => 1 ),
			'rules'        => $rules,
			'requirements' => array_values( $rows ),
		);
		return self::$compiled[ $key ];
	}

	/** Dedicated effects and credential configuration belong to their own operations. */
	private static function is_dedicated_group( string $group ): bool {
		return in_array( $group, array( 'proofing', 'instagram', 'exportImport' ), true );
	}

	/**
	 * Add the settings Lite presents for Pro and nobody registered (ADR 0062 part 1): they are
	 * recognized, so a write naming them reaches its upgrade refusal instead of failing as
	 * unknown, and never usable. Derived from the merged document, so a registration removes them.
	 *
	 * @param array<string,array<string,array>> $by           Recognized field shapes by group (extended).
	 * @param array<string,array>               $rules        Compiled rules by path (extended).
	 * @param array<string,array>               $rows         Requirement rows by path (extended).
	 * @param array{fields:array<int,string>,values:array<string,array<int,string>>} $unregistered Registered_Settings::unregistered().
	 */
	private static function present_unregistered( array &$by, array &$rules, array &$rows, array $unregistered ): void {
		foreach ( $unregistered['fields'] as $path ) {
			list( $group, $field ) = explode( '.', $path, 2 );
			if ( self::is_dedicated_group( $group ) || isset( $by[ $group ][ $field ] ) ) {
				continue;
			}
			$by[ $group ][ $field ] = self::ANY_VALUE;
			$rules[ $path ]         = array(
				'field'               => null,
				'values'              => array(),
				'read_only'           => false,
				'author'              => null,
				'authored'            => false,
				'unregistered'        => true,
				'unregistered_values' => array(),
			);
			$rows[ $path ]          = array( 'path' => $path ) + Availability::UNREGISTERED;
		}
		foreach ( $unregistered['values'] as $path => $values ) {
			list( $group, $field ) = explode( '.', $path, 2 );
			if ( ! isset( $by[ $group ][ $field ]['enum'], $rules[ $path ] ) ) {
				continue;
			}
			$by[ $group ][ $field ]['enum']        = array_values( array_unique( array_merge( $by[ $group ][ $field ]['enum'], $values ) ) );
			$rules[ $path ]['unregistered_values'] = $values;
			// A value Lite already states a requirement for (general.type's paid
			// layouts) keeps that one row; the base Pro row is only for the rest.
			$unstated = array_diff( $values, array_keys( $rules[ $path ]['values'] ) );
			if ( array() === $unstated ) {
				continue;
			}
			$rows[ $path ]           = ( $rows[ $path ] ?? array( 'path' => $path ) );
			$rows[ $path ]['values'] = array_merge( $rows[ $path ]['values'] ?? array(), self::value_requirement_rows( array_fill_keys( $unstated, array( Availability::UNREGISTERED ) ) ) );
		}
	}

	/**
	 * Whether a requested value names a setting or value nobody registered.
	 *
	 * @param array<string,mixed> $rule  Compiled rule.
	 * @param mixed               $value Requested value.
	 */
	private static function is_unregistered( array $rule, $value ): bool {
		return ! empty( $rule['unregistered'] ) || ( is_string( $value ) && in_array( $value, $rule['unregistered_values'] ?? array(), true ) );
	}

	/**
	 * @param array<string,array<int,array{feature:string,scope:string}>> $value_rules Value requirements.
	 * @return array<int,array{value:string,feature:string,scope:string}>
	 */
	private static function value_requirement_rows( array $value_rules ): array {
		$rows = array();
		foreach ( $value_rules as $value => $requirements ) {
			foreach ( $requirements as $requirement ) {
				$rows[] = array( 'value' => $value ) + $requirement;
			}
		}
		return $rows;
	}

	public static function extension( string $slug ): bool {
		$status = Pro_Dependency::extensions();
		return ! empty( $status[ $slug ]['available'] ) && ! empty( $status[ $slug ]['enabled'] ) && Pro_Dependency::extension_contract( $slug );
	}

	private static function constraints( array $shape, array $source ): array {
		foreach ( array( 'enum', 'minimum', 'maximum', 'minItems', 'maxItems', 'uniqueItems', 'minLength', 'maxLength', 'pattern' ) as $key ) {
			if ( array_key_exists( $key, $source ) ) {
				$shape[ $key ] = $source[ $key ];
			}
		}
		if ( 'string' === $shape['type'] && ! isset( $shape['maxLength'] ) ) {
			$shape['maxLength'] = 65536;
		}
		if ( 'array' === $shape['type'] ) {
			$shape['maxItems'] = $shape['maxItems'] ?? 1000;
			$shape['items']    = self::constraints( $shape['items'], $source['items'] ?? array() );
		}
		if ( 'object' === $shape['type'] ) {
			$shape['required'] = array_keys( $shape['properties'] );
			foreach ( $shape['properties'] as $key => $child ) {
				$shape['properties'][ $key ] = self::constraints( $child, $source['properties'][ $key ] ?? array() );
			}
		}
		return $shape;
	}

	/**
	 * @param array<int,array<string,mixed>> $blockers Collected blockers.
	 * @return array<int,array<string,mixed>>
	 */
	private static function unique( array $blockers ): array {
		$out  = array();
		$seen = array();
		foreach ( $blockers as $blocker ) {
			if ( ! is_array( $blocker ) || ! isset( $blocker['reason'], $blocker['feature'], $blocker['remedy'] ) || ! is_array( $blocker['remedy'] ) ) {
				continue;
			}
			$key = $blocker['reason'] . '|' . $blocker['feature'] . '|' . ( $blocker['path'] ?? '' ) . '|' . wp_json_encode( $blocker['value'] ?? null );
			if ( isset( $seen[ $key ] ) ) {
				continue;
			}
			$seen[ $key ] = true;
			$out[]        = $blocker;
		}
		return $out;
	}

	/** Core accepts numeric strings; mutations require actual JSON types recursively. */
	public static function strict_types( $value, array $schema ): bool {
		$type = $schema['type'];
		if ( is_array( $type ) ) {
			foreach ( $type as $candidate ) {
				if ( self::strict_types( $value, array_replace( $schema, array( 'type' => $candidate ) ) ) ) {
					return true;
				}
			}
			return false;
		}
		if ( 'object' === $type ) {
			if ( ! is_array( $value ) || ( $value && array_values( $value ) === $value ) ) {
				return false;
			}
			// No property map means the document is not loaded. Let the explanation judge the request.
			if ( ! array_key_exists( 'properties', $schema ) ) {
				return true;
			}
			foreach ( $value as $key => $child ) {
				if ( ! isset( $schema['properties'][ $key ] ) || ! self::strict_types( $child, $schema['properties'][ $key ] ) ) {
					return false;
				}
			}
			return true;
		}
		if ( 'array' === $type ) {
			if ( ! is_array( $value ) || array_values( $value ) !== $value ) {
				return false;
			}
			foreach ( $value as $child ) {
				if ( ! self::strict_types( $child, $schema['items'] ) ) {
					return false;
				}
			}
			return true;
		}
		return ( 'integer' === $type && is_int( $value ) ) || ( 'number' === $type && ( is_int( $value ) || is_float( $value ) ) ) || ( 'boolean' === $type && is_bool( $value ) ) || ( 'string' === $type && is_string( $value ) );
	}
}
