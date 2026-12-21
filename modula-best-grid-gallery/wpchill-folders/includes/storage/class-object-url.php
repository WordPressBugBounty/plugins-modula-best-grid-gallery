<?php
/**
 * Where a bucket object is, as a URL: the rule that serves offloaded files.
 *
 * @package WPChill_Folders
 */

namespace WPChill\Folders\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Class Object_Url
 *
 * Builds strings only: it never signs and never sends a request. Lite keeps
 * it without Pro, so files offloaded while Pro was active keep their URLs
 * (paid-code-to-pro 28, ticket 16). The signed requests of the storage
 * feature (S3_Compatible_Request) address the bucket through resolve_target().
 */
final class Object_Url {

	/**
	 * @param string $endpoint Custom endpoint URL.
	 * @param string $bucket   Bucket name.
	 * @param string $region   Region.
	 * @return array{host:string,path:string,url:string}
	 */
	public static function resolve_target( $endpoint, $bucket, $region ) {
		if ( '' !== $endpoint ) {
			$endpoint = self::normalize_endpoint( $endpoint );
			// phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- Fallback only: the library's CLI tests load this class without WordPress.
			$parts = function_exists( 'wp_parse_url' ) ? wp_parse_url( $endpoint ) : parse_url( $endpoint );
			if ( is_array( $parts ) && ! empty( $parts['host'] ) ) {
				$scheme = ! empty( $parts['scheme'] ) ? $parts['scheme'] : 'https';
				$host   = $parts['host'];
				if ( ! empty( $parts['port'] ) ) {
					$host .= ':' . $parts['port'];
				}
				$base = isset( $parts['path'] ) ? rtrim( (string) $parts['path'], '/' ) : '';
				$path = $base . '/' . rawurlencode( $bucket );
				if ( '' === $path || '/' !== $path[0] ) {
					$path = '/' . ltrim( $path, '/' );
				}
				return array(
					'host' => $host,
					'path' => $path,
					'url'  => $scheme . '://' . $host . $path,
				);
			}
		}

		/*
		 * Not a service this plugin uses: the host of the site owner's own bucket,
		 * where they moved their media with Modula Pro. Only the visitor's browser
		 * loads the image from it, and nothing here sends a request (readme,
		 * External services).
		 */
		if ( 'us-east-1' === $region ) {
			$host = $bucket . '.s3.amazonaws.com';
		} else {
			$host = $bucket . '.s3.' . $region . '.amazonaws.com';
		}

		return array(
			'host' => $host,
			'path' => '/',
			'url'  => 'https://' . $host . '/',
		);
	}

	/**
	 * Public-read object URL for a key (no signing).
	 *
	 * @param array  $connection Connection fields.
	 * @param string $key        Object key.
	 * @return string Empty when bucket/key missing.
	 */
	public static function public_object_url( array $connection, $key ) {
		$key      = ltrim( str_replace( '\\', '/', (string) $key ), '/' );
		$endpoint = isset( $connection['endpoint'] ) ? trim( (string) $connection['endpoint'] ) : '';
		$region   = isset( $connection['region'] ) ? trim( (string) $connection['region'] ) : '';
		$bucket   = isset( $connection['bucket'] ) ? trim( (string) $connection['bucket'] ) : '';

		if ( '' === $bucket || '' === $key ) {
			return '';
		}

		$target    = self::resolve_target( $endpoint, $bucket, $region );
		$encoded   = implode(
			'/',
			array_map(
				'rawurlencode',
				explode( '/', $key )
			)
		);
		$base_path = rtrim( (string) $target['path'], '/' );
		if ( '/' === $base_path || '' === $base_path ) {
			$path = '/' . $encoded;
		} else {
			$path = $base_path . '/' . $encoded;
		}

		// phpcs:ignore WordPress.WP.AlternativeFunctions.parse_url_parse_url -- Fallback only, as in resolve_target().
		$parts  = function_exists( 'wp_parse_url' ) ? wp_parse_url( $target['url'] ) : parse_url( $target['url'] );
		$scheme = is_array( $parts ) && ! empty( $parts['scheme'] ) ? $parts['scheme'] : 'https';

		return $scheme . '://' . $target['host'] . $path;
	}

	/**
	 * The URL visitors are served for an object: under the connection's public
	 * base URL (a CDN or a custom domain) when it has one, else the unsigned S3
	 * URL of public_object_url(). Signed requests never use it.
	 *
	 * @param array  $connection Connection fields; public_base_url optional, stored normalized.
	 * @param string $key        Object key.
	 * @return string Empty when bucket/key missing.
	 */
	public static function served_object_url( array $connection, $key ) {
		$base = isset( $connection['public_base_url'] ) ? rtrim( trim( (string) $connection['public_base_url'] ), '/' ) : '';
		if ( '' === $base ) {
			return self::public_object_url( $connection, $key );
		}

		$key = ltrim( str_replace( '\\', '/', (string) $key ), '/' );
		if ( '' === $key ) {
			return '';
		}
		return $base . '/' . implode( '/', array_map( 'rawurlencode', explode( '/', $key ) ) );
	}

	/**
	 * Ensure custom endpoints parse as URLs (hosts often omit the scheme).
	 *
	 * @param string $endpoint Endpoint.
	 * @return string
	 */
	public static function normalize_endpoint( $endpoint ) {
		$endpoint = trim( (string) $endpoint );
		if ( '' === $endpoint ) {
			return '';
		}
		if ( ! preg_match( '#^[a-z][a-z0-9+.-]*://#i', $endpoint ) ) {
			return 'https://' . $endpoint;
		}
		return $endpoint;
	}
}
