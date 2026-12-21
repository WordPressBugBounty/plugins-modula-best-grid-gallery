<?php
/**
 * Height a Beta gallery shell reserves before the gallery mounts.
 *
 * @package Modula
 */

namespace Modula\V2\Shortcode;

defined( 'ABSPATH' ) || exit;

/**
 * The server prints a gallery shell; the visitor bundle mounts the layout into
 * it later. A shell that is shorter than the mounted layout pushes the content
 * below it down at mount (a layout shift). This class owns, per gallery type,
 * what the shell reserves:
 *
 * - Parallax: its viewfinder is viewport-height, so a `min-height` declaration.
 * - Uniform Grid and Fit Grid: the image grid's height, in CSS. The server does
 *   not know the container width, so the height is a `calc()` over the shell's
 *   own width: rows of cells one column wide, shaped by the tile aspect (or the
 *   fixed cell height), plus the gaps. Columns, gutter and rows change at the
 *   gallery's own breakpoints.
 * - Every other type: nothing; the shell keeps its 120px minimum.
 *
 * The grid's sizing inputs are the ones the visitor layout derives in
 * JavaScript (settingsToConfig and the responsive resolvers, drawn by
 * EqualCellGridLayout). apps/gallery-shared/utils/equalCellGridReserve.parity.json
 * holds the cases both sides are tested against. Bento has no row here: its
 * rows come from the packing in bentoLayout.js, which has no server copy.
 */
final class Shell_Height_Reserve {

	private const KIND_VIEWPORT        = 'viewport';
	private const KIND_EQUAL_CELL_GRID = 'equal_cell_grid';

	/** Reserve kind per gallery type (`general.type`). */
	private const KIND_BY_TYPE = array(
		'parallax-masonry' => self::KIND_VIEWPORT,
		'uniform-grid'     => self::KIND_EQUAL_CELL_GRID,
		'fit-grid'         => self::KIND_EQUAL_CELL_GRID,
	);

	/** CSS `aspect-ratio` value per `layout.uniformGridTileAspect` preset (uniformGridTileAspect.js). */
	private const TILE_ASPECT_PRESETS = array(
		'square'    => '1 / 1',
		'portrait'  => '3 / 4',
		'landscape' => '4 / 3',
	);

	/** `layout.uniformGridTileAspectCustom`: bounds of each part, and the parts used when one is unreadable. */
	private const RATIO_PART_MIN       = 1;
	private const RATIO_PART_MAX       = 20;
	private const RATIO_WIDTH_DEFAULT  = 16;
	private const RATIO_HEIGHT_DEFAULT = 9;

	/** Fixed cell height (`?modula_uniform_mode=fixed`): bounds in px, and the query values that turn it on. */
	private const FIXED_CELL_HEIGHT_MIN   = 40;
	private const FIXED_CELL_HEIGHT_MAX   = 2000;
	private const FIXED_CELL_HEIGHT_MODES = array( 'fixed', 'height' );

	/** Root states that hold the reserve: before the visitor bundle initializes the root, and initialized with no tile laid out yet. */
	private const STATE_NOT_INITIALIZED = ':not(.modula-gallery-initialized)';
	private const STATE_AWAITING_TILES  = '.modula-gallery-initialized:not(:has(.modula-items .modula-item))';

	/**
	 * What the shell of one gallery reserves.
	 *
	 * @param string               $root_id    The shell's `id` attribute.
	 * @param array<string, mixed> $grouped    Grouped v2 settings.
	 * @param int                  $tile_count Tiles the layout shows when it mounts.
	 * @param array<string, mixed> $query      The request's query arguments; fixed cell height mode is read from them, as the layout reads it from the URL.
	 * @return array{declarations: string, css: string} Declarations for the shell's `style` attribute, and a stylesheet to print before the shell. Either can be empty.
	 */
	public static function for_shell( string $root_id, array $grouped, int $tile_count, array $query = array() ): array {
		$type = $grouped['general']['type'] ?? '';
		$kind = is_string( $type ) ? ( self::KIND_BY_TYPE[ $type ] ?? '' ) : '';

		switch ( $kind ) {
			case self::KIND_VIEWPORT:
				return self::reserve( 'min-height:max(400px,100vh)', '' );
			case self::KIND_EQUAL_CELL_GRID:
				return self::reserve( '', self::equal_cell_grid_css( $root_id, $grouped, $tile_count, $query ) );
			default:
				return self::reserve( '', '' );
		}
	}

	/**
	 * Sizing inputs of a Uniform Grid / Fit Grid, per breakpoint, as the visitor
	 * layout derives them from the same settings.
	 *
	 * @param array<string, mixed> $grouped Grouped v2 settings.
	 * @return array{responsive: bool, desktop: array{columns: int, gutter: float}, tablet: array{columns: int, gutter: float}, mobile: array{columns: int, gutter: float}, tabletUnder: int, phoneUnder: int, aspectCss: string, cellHeight: int}
	 */
	public static function equal_cell_grid_inputs( array $grouped ): array {
		$general    = self::group( $grouped, 'general' );
		$layout     = self::group( $grouped, 'layout' );
		$responsive = self::group( $grouped, 'responsive' );

		$is_responsive = self::is_js_truthy( $responsive['enableResponsive'] ?? null );
		$desktop       = array(
			'columns' => self::desktop_columns( $layout['gridType'] ?? null ),
			'gutter'  => self::gutter( $layout, 'gutter', 10.0 ),
		);
		$tablet        = $desktop;
		$mobile        = $desktop;
		if ( $is_responsive ) {
			$tablet = array(
				'columns' => self::positive_int( $responsive['tabletColumns'] ?? 2, 2 ),
				'gutter'  => self::gutter( $layout, 'tabletGutter', $desktop['gutter'] ),
			);
			$mobile = array(
				'columns' => self::positive_int( $responsive['mobileColumns'] ?? 1, 1 ),
				'gutter'  => self::gutter( $layout, 'mobileGutter', $desktop['gutter'] ),
			);
		}

		return array(
			'responsive'  => $is_responsive,
			'desktop'     => $desktop,
			'tablet'      => $tablet,
			'mobile'      => $mobile,
			'tabletUnder' => self::positive_int( $responsive['treatAsTabletUnder'] ?? 1024, 1024 ),
			'phoneUnder'  => self::positive_int( $responsive['treatAsPhoneUnder'] ?? 600, 600 ),
			'aspectCss'   => self::tile_aspect_css( $layout ),
			'cellHeight'  => self::fixed_cell_height( $general['height'] ?? null ),
		);
	}

	/**
	 * @param string $declarations Declarations for the shell's `style` attribute.
	 * @param string $css          Stylesheet to print before the shell.
	 * @return array{declarations: string, css: string}
	 */
	private static function reserve( string $declarations, string $css ): array {
		return array(
			'declarations' => $declarations,
			'css'          => $css,
		);
	}

	/**
	 * Stylesheet that gives the shell the height of the mounted image grid.
	 *
	 * The height sits on the shell's `::before` as bottom padding, because a
	 * percentage there is a share of the shell's width. The `::before` is a
	 * zero-width float: the shell is at least that tall, and what the shell
	 * holds (the loading message, then the gallery's own wrapper) stays at the
	 * top, where the mounted grid will be. A block in its place would push the
	 * wrapper down and let it jump up at mount, which browsers count as a
	 * layout shift. The reserve holds in the two root states before a tile is
	 * laid out and in no other, so the mounted gallery is as tall as its
	 * content. `:has()` gets a rule of its own: a browser without it drops that
	 * rule only.
	 *
	 * @param string               $root_id    The shell's `id` attribute.
	 * @param array<string, mixed> $grouped    Grouped v2 settings.
	 * @param int                  $tile_count Tiles the layout shows when it mounts.
	 * @param array<string, mixed> $query      The request's query arguments.
	 * @return string CSS, or an empty string when the shell cannot reserve for this gallery.
	 */
	private static function equal_cell_grid_css( string $root_id, array $grouped, int $tile_count, array $query ): string {
		$is_selector_safe = 1 === preg_match( '/^[A-Za-z][A-Za-z0-9_-]*$/', $root_id );
		if ( $tile_count < 1 || ! $is_selector_safe || ! self::is_full_width( $grouped ) ) {
			return '';
		}

		$inputs = self::equal_cell_grid_inputs( $grouped );
		$root   = '#' . $root_id;
		$cell   = self::is_fixed_cell_height_mode( $query )
			? self::fixed_height_cell( $inputs['cellHeight'] )
			: self::aspect_cell( $inputs['aspectCss'] );

		$css = $root . '{' . $cell['inputs'] . self::tracks( $inputs['desktop'], $tile_count ) . ';' . $cell['height']
			. '--modula-shell-cell-min:0px;'
			. '--modula-shell-reserve:calc(var(--modula-shell-rows)*max(var(--modula-shell-cell),var(--modula-shell-cell-min)) + (var(--modula-shell-rows) - 1)*var(--modula-shell-gap))}';
		if ( '' !== $cell['whole_px_min'] ) {
			$css .= '@supports (width:round(down,1px,1px)){' . $root . '{--modula-shell-cell-min:' . $cell['whole_px_min'] . '}}';
		}
		if ( $inputs['responsive'] ) {
			// Phone after tablet: the layout asks for the phone query first, so a phone-wide viewport takes the phone values.
			$css .= '@media (max-width:' . $inputs['tabletUnder'] . 'px){' . $root . '{' . self::tracks( $inputs['tablet'], $tile_count ) . '}}';
			$css .= '@media (max-width:' . $inputs['phoneUnder'] . 'px){' . $root . '{' . self::tracks( $inputs['mobile'], $tile_count ) . '}}';
		}

		// `flow-root` makes the shell contain the float; its own 120px minimum would win over a shorter grid.
		$shell   = '{display:flow-root;min-height:0}';
		$reserve = '::before{content:"";float:left;width:0;padding-bottom:var(--modula-shell-reserve)}';
		$css    .= $root . self::STATE_NOT_INITIALIZED . $shell;
		$css    .= $root . self::STATE_NOT_INITIALIZED . $reserve;
		$css    .= $root . self::STATE_AWAITING_TILES . $shell;
		$css    .= $root . self::STATE_AWAITING_TILES . $reserve;

		return $css;
	}

	/**
	 * Columns, gutter and rows of one breakpoint. A grid fills rows in order, so
	 * an incomplete last row is still a full row.
	 *
	 * @param array{columns: int, gutter: float} $device     Sizing inputs of the breakpoint.
	 * @param int                                $tile_count Tiles the layout shows when it mounts.
	 * @return string Declarations, without a trailing semicolon.
	 */
	private static function tracks( array $device, int $tile_count ): string {
		return '--modula-shell-cols:' . $device['columns']
			// A negative gap is invalid CSS; the mounted grid then draws none.
			. ';--modula-shell-gap:' . self::css_number( max( 0.0, $device['gutter'] ) ) . 'px'
			. ';--modula-shell-rows:' . (int) ceil( $tile_count / $device['columns'] );
	}

	/**
	 * A cell shaped by the tile aspect: one column wide, `--modula-uniform-aspect`
	 * tall. The layout also gives each cell a whole-pixel minimum height from
	 * the floored grid width (uniformGridCellMinHeightPx), which can make a row
	 * up to half a pixel taller.
	 *
	 * @param string $aspect_css CSS `aspect-ratio` value, such as `3 / 4`.
	 * @return array{inputs: string, height: string, whole_px_min: string}
	 */
	private static function aspect_cell( string $aspect_css ): array {
		$columns_gaps = '(var(--modula-shell-cols) - 1)*var(--modula-shell-gap)';

		return array(
			'inputs'       => '--modula-uniform-aspect:' . $aspect_css . ';',
			'height'       => '--modula-shell-col:calc((100% - ' . $columns_gaps . ')/var(--modula-shell-cols));'
				. '--modula-shell-cell:calc(var(--modula-shell-col)/(var(--modula-uniform-aspect)));',
			'whole_px_min' => 'max(1px,round(calc((round(down,100%,1px) - ' . $columns_gaps . ')/var(--modula-shell-cols)/(var(--modula-uniform-aspect))),1px))',
		);
	}

	/**
	 * A cell of the fixed cell height mode: `--modula-uniform-cell-h` tall at every width.
	 *
	 * @param int $cell_height Cell height in px.
	 * @return array{inputs: string, height: string, whole_px_min: string}
	 */
	private static function fixed_height_cell( int $cell_height ): array {
		return array(
			'inputs'       => '--modula-uniform-cell-h:' . $cell_height . 'px;',
			'height'       => '--modula-shell-cell:var(--modula-uniform-cell-h);',
			'whole_px_min' => '',
		);
	}

	/**
	 * The gallery width setting is applied to the root when the gallery mounts.
	 * At any width other than the default the shell is wider than the mounted
	 * root, and a reserve taken from the shell's width would be wrong.
	 *
	 * @param array<string, mixed> $grouped Grouped v2 settings.
	 * @return bool
	 */
	private static function is_full_width( array $grouped ): bool {
		$width = self::group( $grouped, 'general' )['width'] ?? '';
		$width = is_string( $width ) ? trim( $width ) : '';

		return '' === $width || '100%' === $width;
	}

	/**
	 * @param array<string, mixed> $query The request's query arguments.
	 * @return bool Whether `modula_uniform_mode` asks for fixed cell height (EqualCellGridLayout reads the same argument).
	 */
	private static function is_fixed_cell_height_mode( array $query ): bool {
		$mode = $query['modula_uniform_mode'] ?? '';

		return is_string( $mode ) && in_array( strtolower( $mode ), self::FIXED_CELL_HEIGHT_MODES, true );
	}

	/**
	 * Desktop columns: 2 to 12; one column becomes two; anything else is four (clampUniformGridColumnCount).
	 *
	 * @param mixed $grid_type `layout.gridType`.
	 * @return int
	 */
	private static function desktop_columns( $grid_type ): int {
		$columns = self::js_parse_int( $grid_type );
		if ( 1 === $columns ) {
			return 2;
		}
		$is_in_range = null !== $columns && $columns >= 2 && $columns <= 12;

		return $is_in_range ? $columns : 4;
	}

	/**
	 * @param array<string, mixed> $layout   Grouped `layout` settings.
	 * @param string               $key      Gutter key.
	 * @param float                $fallback Gutter when the key is missing or not a number.
	 * @return float Gutter in px. A stored null or empty string is 0, as in the layout.
	 */
	private static function gutter( array $layout, string $key, float $fallback ): float {
		if ( ! array_key_exists( $key, $layout ) ) {
			return $fallback;
		}
		$gutter = self::js_number( $layout[ $key ] );

		return null === $gutter ? $fallback : $gutter;
	}

	/**
	 * @param array<string, mixed> $layout Grouped `layout` settings.
	 * @return string CSS `aspect-ratio` value of a tile (resolveUniformGridTileAspect).
	 */
	private static function tile_aspect_css( array $layout ): string {
		$mode = $layout['uniformGridTileAspect'] ?? '';
		$mode = is_string( $mode ) ? strtolower( trim( $mode ) ) : '';
		if ( 'custom' !== $mode ) {
			return self::TILE_ASPECT_PRESETS[ $mode ] ?? self::TILE_ASPECT_PRESETS['square'];
		}

		$custom = $layout['uniformGridTileAspectCustom'] ?? array();
		$custom = is_array( $custom ) ? $custom : array();

		return self::ratio_part( $custom, 'width', self::RATIO_WIDTH_DEFAULT ) . ' / ' . self::ratio_part( $custom, 'height', self::RATIO_HEIGHT_DEFAULT );
	}

	/**
	 * @param array<string, mixed> $custom   `layout.uniformGridTileAspectCustom`.
	 * @param string               $key      `width` or `height`.
	 * @param int                  $fallback Part used when the stored one is unreadable or below the minimum.
	 * @return int
	 */
	private static function ratio_part( array $custom, string $key, int $fallback ): int {
		$number = array_key_exists( $key, $custom ) ? self::js_number( $custom[ $key ] ) : null;
		$part   = null === $number ? 0 : (int) round( $number );
		if ( $part < self::RATIO_PART_MIN ) {
			$part = $fallback;
		}

		return min( self::RATIO_PART_MAX, max( self::RATIO_PART_MIN, $part ) );
	}

	/**
	 * @param mixed $height `general.height`: desktop, tablet and mobile heights.
	 * @return int Cell height of the fixed cell height mode, in px (uniformGridFixedCellHeightPx).
	 */
	private static function fixed_cell_height( $height ): int {
		$heights = is_array( $height ) ? $height : array( 800 );
		$desktop = self::js_parse_int( $heights[0] ?? 800 );
		if ( null === $desktop ) {
			return self::FIXED_CELL_HEIGHT_MIN;
		}

		return min( self::FIXED_CELL_HEIGHT_MAX, max( self::FIXED_CELL_HEIGHT_MIN, $desktop ) );
	}

	/**
	 * @param mixed $value    Stored count or width.
	 * @param int   $fallback Value used when the stored one is not a whole number above zero.
	 * @return int
	 */
	private static function positive_int( $value, int $fallback ): int {
		$number = self::js_parse_int( $value );

		return null !== $number && $number > 0 ? $number : $fallback;
	}

	/**
	 * @param array<string, mixed> $grouped Grouped v2 settings.
	 * @param string               $name    Group name.
	 * @return array<string, mixed> The group, or an empty array when it is missing.
	 */
	private static function group( array $grouped, string $name ): array {
		return isset( $grouped[ $name ] ) && is_array( $grouped[ $name ] ) ? $grouped[ $name ] : array();
	}

	/**
	 * JavaScript truthiness of a stored flag, as `settingsToConfig` tests it.
	 *
	 * @param mixed $value Stored flag.
	 * @return bool
	 */
	private static function is_js_truthy( $value ): bool {
		return ! in_array( $value, array( null, false, 0, 0.0, '' ), true );
	}

	/**
	 * JavaScript `parseInt( value, 10 )`: the leading whole number of the value's text.
	 *
	 * @param mixed $value Stored value.
	 * @return int|null Null where JavaScript gives NaN.
	 */
	private static function js_parse_int( $value ) {
		if ( is_int( $value ) ) {
			return $value;
		}
		if ( is_float( $value ) ) {
			return is_finite( $value ) ? (int) $value : null;
		}
		if ( ! is_string( $value ) || 1 !== preg_match( '/^\s*([+-]?\d+)/', $value, $match ) ) {
			return null;
		}

		return (int) $match[1];
	}

	/**
	 * JavaScript `Number( value )` for the stored scalars a setting can hold.
	 *
	 * @param mixed $value Stored value.
	 * @return float|null Null where JavaScript gives NaN.
	 */
	private static function js_number( $value ) {
		if ( null === $value || is_bool( $value ) ) {
			return (float) $value;
		}
		if ( is_int( $value ) || is_float( $value ) ) {
			return is_finite( (float) $value ) ? (float) $value : null;
		}
		if ( ! is_string( $value ) ) {
			return null;
		}
		$text = trim( $value );
		if ( '' === $text ) {
			return 0.0;
		}

		return is_numeric( $text ) ? (float) $text : null;
	}

	/**
	 * @param float $number Number to print in CSS.
	 * @return string Up to three decimals, without trailing zeros; the decimal point does not follow the locale.
	 */
	private static function css_number( float $number ): string {
		$text = number_format( $number, 3, '.', '' );

		return rtrim( rtrim( $text, '0' ), '.' );
	}
}
