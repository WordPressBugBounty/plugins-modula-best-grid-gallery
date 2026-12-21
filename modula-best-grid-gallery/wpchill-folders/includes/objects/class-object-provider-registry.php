<?php
/**
 * Object providers by object type. The attachment provider is the media
 * scope's; a host registers one for each type its scope holds. As a provider
 * itself, the registry answers each call through the provider of the type.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Objects;

defined( 'ABSPATH' ) || exit;

/**
 * Class Object_Provider_Registry
 */
final class Object_Provider_Registry implements Foldable_Object_Provider {

	/**
	 * @var array<string, Foldable_Object_Provider>
	 */
	private $providers;

	/**
	 * The attachment provider is always known.
	 */
	public function __construct() {
		$this->providers = array( 'attachment' => new Wp_Attachment_Object_Provider() );
	}

	/**
	 * Register the provider for a host object type, or replace it. The
	 * attachment provider cannot be replaced.
	 *
	 * @param string                   $object_type Object type (`sanitize_key`).
	 * @param Foldable_Object_Provider $provider    Provider.
	 * @return bool True when registered.
	 */
	public function register( $object_type, Foldable_Object_Provider $provider ) {
		$object_type = sanitize_key( (string) $object_type );
		if ( '' === $object_type || 'attachment' === $object_type ) {
			return false;
		}
		$this->providers[ $object_type ] = $provider;
		return true;
	}

	/**
	 * @param string $object_type Object type.
	 * @return Foldable_Object_Provider|null
	 */
	public function provider( $object_type ) {
		$object_type = (string) $object_type;
		return isset( $this->providers[ $object_type ] ) ? $this->providers[ $object_type ] : null;
	}

	/**
	 * {@inheritdoc}
	 *
	 * A type with no provider has no objects.
	 */
	public function list_objects( $object_type = 'attachment' ) {
		$provider = $this->provider( $object_type );
		return null === $provider ? array() : $provider->list_objects( $object_type );
	}

	/**
	 * {@inheritdoc}
	 */
	public function count_objects( $object_type = 'attachment' ) {
		$provider = $this->provider( $object_type );
		return null === $provider ? 0 : $provider->count_objects( $object_type );
	}

	/**
	 * {@inheritdoc}
	 */
	public function count_objects_not_in( array $object_ids, $object_type = 'attachment' ) {
		$provider = $this->provider( $object_type );
		return null === $provider ? 0 : $provider->count_objects_not_in( $object_ids, $object_type );
	}

	/**
	 * {@inheritdoc}
	 */
	public function existing_object_ids( array $object_ids, $object_type = 'attachment' ) {
		$provider = $this->provider( $object_type );
		return null === $provider || array() === $object_ids ? array() : $provider->existing_object_ids( $object_ids, $object_type );
	}
}
