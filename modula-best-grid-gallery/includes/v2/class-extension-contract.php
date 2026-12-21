<?php
/**
 * The Lite–Pro extension contract (ADR 0062, "The handshake and the contract
 * number").
 *
 * The single answer to "does this Lite still carry feature X" and "which
 * features wait for a Pro update". Pro declares the contract it was built for
 * in MODULA_PRO_EXTENSION_CONTRACT and asks `modula_extension_accepts()` before
 * it registers its copy of a moved feature, whole or not at all.
 *
 * @package Modula
 */

namespace Modula\V2;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Extension_Contract {

	/**
	 * The shape of the seams in ADR 0062. Rises when a seam changes in a way an
	 * older counterpart cannot use.
	 */
	public const VERSION = 1;

	/**
	 * The oldest Pro contract this Lite still serves.
	 */
	public const MINIMUM_PRO = 1;

	/**
	 * The one list of features whose code this Lite no longer carries: slug =>
	 * a function returning the translated label. A move ticket adds its row in
	 * the same change that removes the code, for example
	 * `'type-bento' => static fn() => __( 'Bento gallery type', 'modula-best-grid-gallery' )`.
	 * Not filterable: Pro must not be able to change what Lite carries. Labels
	 * are functions so that `accepts()`, which Pro calls before `init`, never
	 * loads translations (WordPress 6.7+ warns when that happens too early).
	 *
	 * @return array<string, callable(): string>
	 */
	private static function features(): array {
		return array(
			// Paid gallery types: `type-<general.type value>` (ticket 22 proved the first; ticket 30 adds the rest).
			'type-bento'            => static fn() => __( 'Bento gallery type', 'modula-best-grid-gallery' ),
			'type-bnb'              => static fn() => __( 'BnB gallery type', 'modula-best-grid-gallery' ),
			'type-story'            => static fn() => __( 'Story gallery type', 'modula-best-grid-gallery' ),
			'type-parallax-masonry' => static fn() => __( 'Parallax masonry gallery type', 'modula-best-grid-gallery' ),
			'type-showcase'         => static fn() => __( 'Showcase gallery type', 'modula-best-grid-gallery' ),
			'type-slider'           => static fn() => __( 'Slider gallery type', 'modula-best-grid-gallery' ),
			'type-video'            => static fn() => __( 'Video gallery type', 'modula-best-grid-gallery' ),
			'type-freeform'         => static fn() => __( 'Freeform gallery type', 'modula-best-grid-gallery' ),
			// Visitor runtime modules: the slug is the module id (ticket 23) and the `slideshow` group (ticket 35).
			'slideshow'             => static fn() => __( 'Lightbox slideshow', 'modula-best-grid-gallery' ),
			// A photo's own link: a module (the lightbox hooks, `useGallery`, `prepareItem`), the `deeplink` group and its URL preview row (`fieldControl`) (ticket 35).
			'deeplink'              => static fn() => __( "A photo's own link", 'modula-best-grid-gallery' ),
			// Filters: the catalog step (`modula_gallery_catalog`: the payload's `filtering`, the first page's narrowing) (ticket 36).
			'filters'               => static fn() => __( 'Gallery filters', 'modula-best-grid-gallery' ),
			// Pagination, load more and infinite scroll: the catalog step's first-page slice and `pagination`, the later-pages route (ticket 37).
			'pagination'            => static fn() => __( 'Pagination, load more and infinite scroll', 'modula-best-grid-gallery' ),
			// The magnifier and the Zoom button: a module, its settings group and the `lightbox.zoom` field (ticket 31).
			'zoom'                  => static fn() => __( 'Lightbox zoom', 'modula-best-grid-gallery' ),
			// Grid and lightbox protection: a module (`useGallery`, the lightbox hooks) and the `protection` group (ticket 32).
			'image-guardian'        => static fn() => __( 'Image Guardian', 'modula-best-grid-gallery' ),
			// The download buttons: a module (`chrome`, `lightboxOptions`), the `download` group and two lightbox fields (ticket 33).
			'download'              => static fn() => __( 'Download and Download all', 'modula-best-grid-gallery' ),
			// The lightbox's EXIF line: a module (`lightboxOptions`), the `exif` group, its result row (`fieldControl`) and the image panel's section (`imageEditSection`) (ticket 34).
			'exif'                  => static fn() => __( 'EXIF shooting data', 'modula-best-grid-gallery' ),
			// Paid values of a free field: the premium hover presets, values of `motion.hover` (ticket 38).
			'hover-presets'         => static fn() => __( 'Premium hover presets', 'modula-best-grid-gallery' ),
			// Editor slots: the hover builder's Customize section (`auxiliaryPanelSection`) (ticket 38).
			'hover-customize'       => static fn() => __( 'Hover effect customization', 'modula-best-grid-gallery' ),
			// Editor slots: the canvas toolbar Sort's automatic modes (`sortMode`); Custom order and Reorder stay Lite's (ticket 61).
			'sort-modes'            => static fn() => __( 'Automatic gallery sorting', 'modula-best-grid-gallery' ),
			// Editor slots: the canvas's selection mode and Bulk edit (`canvasSelection`); one image's panel stays Lite's (ticket 62).
			'bulk-edit'             => static fn() => __( 'Select multiple and Bulk edit', 'modula-best-grid-gallery' ),
			// A gallery's own licensing: the settings group, the License tiles (`fieldControl`) (ticket 40).
			'image-licensing'       => static fn() => __( 'Image licensing for a gallery', 'modula-best-grid-gallery' ),
			// Editor slots: the canvas preview (`canvasOverlay`) and the image panel's section (`imageEditSection`) (ticket 39).
			'watermark-preview'     => static fn() => __( 'Watermark preview in the gallery editor', 'modula-best-grid-gallery' ),
			// Folders library features: their routes, workspace scripts and abilities (ticket 27).
			'collections'           => static fn() => __( 'Collections', 'modula-best-grid-gallery' ),
			'discovery'             => static fn() => __( 'Unused and duplicate file discovery', 'modula-best-grid-gallery' ),
			// Storage: connections, source groups with bucket browsing, ingest, offload and onload with their
			// jobs, the storage check and page, the client's place slots and the storage and transfer abilities (ticket 29).
			'storage'               => static fn() => __( 'Storage offload', 'modula-best-grid-gallery' ),
			// Lite's gallery seams (`modula_gallery_item_rows` and the rest), the `itemsAdd` and `topBarItem` editor
			// slots, the Media Library create and the abilities (ticket 26).
			'bound-gallery'         => static fn() => __( 'Bound galleries', 'modula-best-grid-gallery' ),
		);
	}

	/**
	 * Features whose code this Lite no longer carries, slug => translated label.
	 * Call at `init` or later.
	 *
	 * @return array<string, string>
	 */
	public static function moved(): array {
		return array_map(
			static function ( callable $label ): string {
				return $label();
			},
			self::features()
		);
	}

	/**
	 * Whether Lite accepts a Pro copy of a feature: the feature moved out of Lite
	 * and the Pro's contract is one Lite serves. A newer contract is accepted;
	 * Pro registers in the shape of `VERSION` or not at all.
	 *
	 * @param mixed $feature      Feature slug.
	 * @param mixed $pro_contract The contract number Pro was built for.
	 * @return bool False for any malformed input (Pro calls this at boot; it must not throw).
	 */
	public static function accepts( $feature, $pro_contract ): bool {
		return self::accepts_from( self::features(), $feature, $pro_contract );
	}

	/**
	 * Whether Lite accepts the active Pro's copy of a feature: `accepts()` with the
	 * contract the active Pro declares (none when Pro is absent or predates the
	 * contract). What a stub operation family asks before it admits Pro's
	 * executor (ADR 0062 part 7), so Lite never names a Pro class for it.
	 *
	 * @param mixed $feature Feature slug.
	 * @return bool
	 */
	public static function pro_accepts( $feature ): bool {
		return self::accepts( $feature, defined( 'MODULA_PRO_EXTENSION_CONTRACT' ) ? MODULA_PRO_EXTENSION_CONTRACT : null );
	}

	/**
	 * The accepts decision over a given moved list.
	 *
	 * @param array<string, mixed>  $moved        Moved features keyed by slug (only the keys are read).
	 * @param mixed                 $feature      Feature slug.
	 * @param mixed                 $pro_contract The contract number Pro was built for.
	 * @return bool
	 */
	public static function accepts_from( array $moved, $feature, $pro_contract ): bool {
		if ( ! is_string( $feature ) || ! is_int( $pro_contract ) ) {
			return false;
		}
		return isset( $moved[ $feature ] ) && $pro_contract >= self::MINIMUM_PRO;
	}

	/**
	 * Whether the active Pro predates the move: Compatible Pro that declares no
	 * contract, or one below `MINIMUM_PRO`. A Pro below Compatible Pro has its
	 * own notice and is not outdated here.
	 *
	 * @return bool
	 */
	public static function pro_is_outdated(): bool {
		return self::pro_is_outdated_for(
			defined( 'MODULA_PRO_VERSION' ) ? MODULA_PRO_VERSION : null,
			defined( 'MODULA_PRO_EXTENSION_CONTRACT' ) ? MODULA_PRO_EXTENSION_CONTRACT : null
		);
	}

	/**
	 * The outdated decision for a given Pro version and contract.
	 *
	 * @param mixed $pro_version  Pro version, null when Pro is not active.
	 * @param mixed $pro_contract Pro's contract constant, null when undefined. Anything but an integer counts as none.
	 * @return bool
	 */
	public static function pro_is_outdated_for( $pro_version, $pro_contract ): bool {
		if ( null === $pro_version || ! modula_is_compatible_pro_version( $pro_version ) ) {
			return false;
		}
		return ! is_int( $pro_contract ) || $pro_contract < self::MINIMUM_PRO;
	}

	/**
	 * Labels of the features that wait for a Pro update: every moved feature
	 * while the Pro is outdated, none otherwise.
	 *
	 * @return string[]
	 */
	public static function waiting_labels(): array {
		return self::pro_is_outdated() ? array_values( self::moved() ) : array();
	}

	/**
	 * The outdated-Pro notice copy.
	 *
	 * @param string[] $labels      Labels of the waiting features.
	 * @param string   $plugins_url The plugins screen the notice is shown on.
	 * @return string HTML.
	 */
	public static function notice_message( array $labels, string $plugins_url ): string {
		return sprintf(
			/* translators: 1: comma-separated feature names, 2: plugins screen URL */
			__( 'These Modula Pro features are off until you update Modula Pro: %1$s. This version of Modula no longer includes them, and your Modula Pro is too old to provide them. Please <a href="%2$s">update Modula Pro</a>.', 'modula-best-grid-gallery' ),
			esc_html( implode( ', ', $labels ) ),
			esc_url( $plugins_url )
		);
	}

	/**
	 * What the visitor gallery and the editor pass to their client registries:
	 * the contract number, the minimum an outside entry must carry, and the
	 * slugs of the moved features (the module ids the gallery module registry
	 * accepts). No labels: nothing here loads translations.
	 *
	 * @return array{version: int, minimum: int, moved: array<int, string>}
	 */
	public static function boot_data(): array {
		return array(
			'version' => self::VERSION,
			'minimum' => self::MINIMUM_PRO,
			'moved'   => array_keys( self::features() ),
		);
	}
}
