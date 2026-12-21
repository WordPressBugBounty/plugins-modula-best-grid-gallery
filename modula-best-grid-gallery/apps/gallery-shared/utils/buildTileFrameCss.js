/**
 * Style frame CSS (border, corner radius, shadow) on gallery tile shells.
 *
 * @package
 */

/**
 * Resolved Style frame values (story already zeroed by the caller).
 *
 * @typedef {Object} TileFrame
 * @property {string}  galleryType              Gallery type slug.
 * @property {number}  borderSizePx             Border width in whole pixels.
 * @property {number}  borderRadiusPx           Corner radius in whole pixels.
 * @property {number}  shadowSize               Shadow blur in pixels.
 * @property {string}  borderColor              Border color.
 * @property {string}  shadowColor              Shadow color.
 * @property {boolean} [captionBelowImage]      Captions → Where it sits is "Under the image".
 * @property {string}  [captionBelowBackground] Captions → Background fill of the under-image card; '' is transparent.
 */

/**
 * Gallery types whose tile frame does not wrap the under-image caption:
 * Polaroid draws its own card and chin, Slider and Story slides take no tile
 * frame, and Showcase frames only the wrapper the centre photo grows with.
 */
const TYPES_WITHOUT_CAPTION_BELOW_CARD = [
	'polaroid',
	'slider',
	'story',
	'showcase',
];

/**
 * Radius that content nested in the frame is clipped at: the outer radius
 * minus the border width.
 *
 * @param {Pick<TileFrame, 'borderRadiusPx'|'borderSizePx'>} frame Resolved frame values.
 * @return {number} Radius in whole pixels, never negative.
 */
function innerRadiusPx(frame) {
	return Math.max(0, frame.borderRadiusPx - frame.borderSizePx);
}

/**
 * Whether the gallery type's tile frame wraps the photo and the caption under
 * it like a card (and so takes the Captions → Background fill).
 *
 * @param {string} galleryType Gallery type slug.
 * @return {boolean} True when the tile is the card.
 */
export function wrapsCaptionBelowCard(galleryType) {
	return !TYPES_WITHOUT_CAPTION_BELOW_CARD.includes(galleryType);
}

/**
 * Whether the tile frame wraps the photo and the caption under it like a card
 * with rounded corners.
 *
 * @param {Pick<TileFrame, 'galleryType'|'borderRadiusPx'>} frame Resolved frame values.
 * @return {boolean} True when the card's corners are rounded.
 */
function isRoundedCaptionBelowCard(frame) {
	return frame.borderRadiusPx > 0 && wrapsCaptionBelowCard(frame.galleryType);
}

/**
 * Padding around the under-image caption: the user's "Padding around text",
 * never less than what keeps the text box inside the card's rounded bottom
 * corners. A box inset by `p` on both sides of a corner of radius `r` clears
 * the curve when `p >= r * (1 - 1/√2)`; `r` is the inner radius, the curve
 * the caption sits against.
 *
 * The markup sets the padding inline and the dynamic style sets it in CSS;
 * both take it from here so they agree.
 *
 * @param {number}                                                         paddingPx User padding in whole pixels.
 * @param {Pick<TileFrame, 'galleryType'|'borderRadiusPx'|'borderSizePx'>} frame     Resolved frame values.
 * @return {number} Padding in whole pixels.
 */
export function resolveCaptionBelowPaddingPx(paddingPx, frame) {
	if (!isRoundedCaptionBelowCard(frame)) {
		return paddingPx;
	}
	const cornerClearancePx = Math.ceil(
		innerRadiusPx(frame) * (1 - Math.SQRT1_2)
	);
	return Math.max(paddingPx, cornerClearancePx);
}

/**
 * Under-image caption: the frame stays on the tile, which keeps
 * overflow:visible so the caption, hover lift, tilt and spotlight are not
 * clipped. The photo is the card's top and follows the frame's curve at the
 * inner radius; without a caption block under it (no text, or the compact
 * caption popover) the photo is the whole card and rounds all four corners.
 *
 * The Background fill goes on the same tile: in Masonry and Uniform grid it is
 * the frame itself, and `padding-box` keeps the fill inside the border, where
 * the padding box's corners follow the inner curve; in Custom grid, Creative,
 * Justified and Freeform it is the item nested in the frame shell, which has
 * no border and is rounded at the inner radius or clipped by the shell. A
 * background needs no clipping, so the tile stays overflow:visible.
 *
 * @param {string}    root  Scoped gallery root selector.
 * @param {TileFrame} frame Resolved frame values.
 * @return {string} CSS rules; empty when the card is square and has no fill.
 */
function buildCaptionBelowCardCss(root, frame) {
	const tile = `${root} .modula-item.modula-caption-below-image`;
	let css = '';
	if (frame.captionBelowBackground) {
		css += `${tile}{background-color:${frame.captionBelowBackground};background-clip:padding-box;}`;
	}
	if (isRoundedCaptionBelowCard(frame)) {
		css +=
			`${tile} > .modula-item-image-area{border-radius:${innerRadiusPx(
				frame
			)}px;}` +
			`${tile}:has(> .modula-item-below-caption) > .modula-item-image-area{border-bottom-left-radius:0;border-bottom-right-radius:0;}`;
	}
	return css;
}

/**
 * @param {TileFrame} frame Resolved frame values.
 * @return {string} The frame's `box-shadow` value.
 */
function frameShadow(frame) {
	return `${frame.shadowColor} 0 0 ${Math.round(frame.shadowSize)}px`;
}

/**
 * Showcase rules beside the shared frame: the border and radius go on
 * `.modula-showcase__scale` through the shared selectors.
 *
 * @param {string}    root          Scoped gallery root selector.
 * @param {TileFrame} frame         Resolved frame values.
 * @param {boolean}   hasTileShadow Whether the frame has a shadow.
 * @return {string} CSS rules; empty when no frame value applies.
 */
function buildShowcaseFrameCss(root, frame, hasTileShadow) {
	const { borderRadiusPx, shadowSize } = frame;
	let css = '';
	if (borderRadiusPx > 0) {
		// Hover lift and tilt draw their shadow on the slide; it follows the corners.
		css += `${root} .modula-item.modula-showcase__slide{border-radius:${borderRadiusPx}px;}`;
		/*
		 * The Showcase wrapper cannot clip (the canvas admin toolbar and the
		 * expandable socials are its children); its media shell already does.
		 */
		css += `${root} .modula-showcase__hover-media{border-radius:${innerRadiusPx(
			frame
		)}px;}`;
	}
	if (hasTileShadow) {
		/*
		 * `_showcase.scss` draws the shadow on the wrapper the centre photo
		 * grows with (or the Lift or Tilt hover shadow while one shows), and
		 * pads the strip's viewport by the blur so the shadow is not clipped.
		 */
		css += `${root} .modula-showcase{--modula-showcase-frame-shadow:${frameShadow(
			frame
		)};--modula-showcase-frame-blur:${Math.round(shadowSize)}px;}`;
	}
	return css;
}

/**
 * @param {string}    root  Scoped gallery root selector (e.g. `#modula-12`).
 * @param {TileFrame} frame Resolved frame values.
 * @return {string} CSS rules; empty when no frame value applies.
 */
export function buildTileFrameCss(root, frame) {
	const {
		galleryType,
		borderSizePx,
		borderRadiusPx,
		shadowSize,
		borderColor,
	} = frame;
	/*
	 * Story/slider slides are carousel pages; global tile border/shadow/radius is for grid tiles.
	 * Without this guard, `#modula-N .modula-item` (ID specificity) overrides slide chrome.
	 * Story also zeros these in settingsToConfig so Uniform → Story cannot leak frame chrome.
	 * Slider Style frame is applied separately onto the image card / media shell.
	 * Both slide classes: markup Lite's item preparation did not write (older
	 * or third-party slides) may carry only the legacy one.
	 */
	const carouselSlideGuard =
		galleryType === 'story' || galleryType === 'slider'
			? ':not(.modula-carousel__slide):not(.f-carousel__slide)'
			: '';
	const isShowcase = galleryType === 'showcase';
	/*
	 * Showcase enlarges the centre photo by scaling `.modula-showcase__scale`
	 * inside the slide; a frame on the slide stays small and the photo covers
	 * it. The frame goes on the scaled wrapper so it grows with the photo.
	 * The slide keeps transform and box-shadow free for hover lift and tilt.
	 */
	const slideGuard = isShowcase
		? ':not(.modula-showcase__slide)'
		: carouselSlideGuard;
	const tileShellSelectors = [
		`${root} .modula-item${slideGuard}`,
		`${root} .modula-justified-tile`,
		`${root} .modula-bnb-hero`,
		`${root} .modula-bnb-featured-cell`,
		`${root} .modula-bnb-grid-cell`,
		`${root} .modula-template__slot`,
		// Freeform's overflow:hidden shell rounds and clips its content but never its own shadow.
		`${root} .modula-freeform__tile`,
	];
	/*
	 * The Showcase wrapper takes the border and radius from here; its shadow
	 * comes from `_showcase.scss`, which also hands it to Lift and Tilt.
	 */
	const tileFrameSelectors = [
		...tileShellSelectors,
		...(isShowcase ? [`${root} .modula-showcase__scale`] : []),
	].join(',');
	const nestedTileFrameResetSelectors = [
		`${root} .modula-item-tiled > .modula-item`,
		`${root} .modula-justified-tile > .modula-item`,
		`${root} .modula-bnb-hero > .modula-item`,
		`${root} .modula-bnb-featured-cell > .modula-item`,
		`${root} .modula-bnb-grid-cell > .modula-item`,
	].join(',');
	const hasTileShadow = shadowSize > 0 && galleryType !== 'polaroid';

	let css = '';
	// Templates define their own rounding in `_template.scss`; override it from Style->borderRadius
	// (including the zero case) so preview matches what the editor controls.
	if (galleryType === 'template') {
		css += `${root} .modula-template__slot{border-radius:${borderRadiusPx}px;}`;
	}
	if (borderSizePx > 0) {
		css += `${tileFrameSelectors}{border:${borderSizePx}px solid ${borderColor};box-sizing:border-box;}`;
	}
	if (borderRadiusPx > 0) {
		css += `${tileFrameSelectors}{border-radius:${borderRadiusPx}px;}`;
	}
	if (hasTileShadow) {
		css += `${tileShellSelectors.join(',')}{box-shadow:${frameShadow(
			frame
		)};}`;
		/*
		 * BnB frame chrome lives on the cell; overflow:visible keeps box-shadow
		 * from being clipped. Image clipping is handled on nested items below.
		 */
		css += `${root} .modula-bnb-hero,${root} .modula-bnb-featured-cell,${root} .modula-bnb-grid-cell{overflow:visible;}`;
	}
	if (borderSizePx > 0 || borderRadiusPx > 0 || hasTileShadow) {
		css += `${nestedTileFrameResetSelectors}{border:none;box-shadow:none;border-radius:0;}`;
	}
	/*
	 * The frame's shell may be overflow:visible (BnB cells and, with a shadow,
	 * the Custom grid, Creative and Justified visitor shells), so the nested
	 * content is clipped at the inner radius (outer radius minus border width).
	 */
	if (borderRadiusPx > 0) {
		const innerRadius = innerRadiusPx(frame);
		/*
		 * Tiled and justified shells keep overflow:visible under a shadow so
		 * hover lift and spotlight still move past the tile. Only the radius is
		 * set here: the nested item's own `.modula-item { overflow: hidden }`
		 * does the clipping. Caption-below-image keeps its overflow:visible and
		 * rounds the photo instead (buildCaptionBelowCardCss). Freeform shells
		 * (no `.modula-item`) and Polaroid slots (frame child) do not match.
		 */
		const tileClipSelectors = [
			`${root} .modula-item.modula-item-tiled > .modula-item`,
			`${root} .modula-justified-tile > .modula-item`,
		].join(',');
		css += `${tileClipSelectors}{border-radius:${innerRadius}px;}`;
		const bnbClipSelectors = [
			`${root} .modula-bnb-hero > .modula-item`,
			`${root} .modula-bnb-featured-cell > .modula-item`,
			`${root} .modula-bnb-grid-cell > .modula-item`,
			`${root} .modula-bnb-lightbox-only-overlay`,
			`${root} .modula-bnb-featured-cell--has-more::after`,
		].join(',');
		css += `${bnbClipSelectors}{border-radius:${innerRadius}px;overflow:hidden;}`;
	}
	if (
		frame.captionBelowImage === true &&
		wrapsCaptionBelowCard(galleryType)
	) {
		css += buildCaptionBelowCardCss(root, frame);
	}
	if (isShowcase) {
		css += buildShowcaseFrameCss(root, frame, hasTileShadow);
	}
	/* Polaroid: frame shadow/border live on `.modula-polaroid-frame`, not the slot shell. */
	if (galleryType === 'polaroid') {
		css += `${root} .modula-polaroid-slot{box-shadow:none !important;border:none !important;border-radius:0 !important;}`;
	}
	return css;
}
