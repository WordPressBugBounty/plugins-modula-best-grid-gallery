/**
 * Polaroid with "Same size for each" off: each print is sized from its photo.
 *
 * A print is the white frame on top and at the sides, the photo at its own
 * aspect ratio, and the chin under it (the space under the photo, or the
 * caption chin). The frame and the chin are added to the photo, so a small
 * print still shows its photo whole.
 *
 * @package
 */

import { hashLayoutSeedString } from './packeryLayout';

/** Aspect ratio (width ÷ height) used when a photo's size is not known. */
const UNKNOWN_ASPECT = 1;
const MIN_ASPECT = 0.25;
const MAX_ASPECT = 4;

/** Rows are never planned shorter than this photo height (px). */
const MIN_TARGET_PHOTO_HEIGHT = 100;

/** At randomness 1, a row's planned height varies by ±20 %. */
const ROW_HEIGHT_JITTER = 0.4;

/** At randomness 1, a print is up to 30 % smaller than its place in the row. */
const PRINT_SHRINK = 0.3;

const TARGET_SEARCH_STEPS = 24;

/** Photo height (px) kept above the height at which a print turns square. */
const ORIENTATION_MARGIN = 1;

/**
 * Input of `packFreePolaroidPrints`. Lengths that are not a number count as 0.
 *
 * @typedef {Object} FreePolaroidOptions
 * @property {number}   containerWidth Gallery width (px).
 * @property {number}   minHeight      Minimum section height (px); the section grows past it when the prints need more room.
 * @property {number}   gutter         Gap between prints (px).
 * @property {number}   randomFactor   0–1: how much row heights and print sizes vary.
 * @property {number}   layoutSeed     Seed for the variation, so every render gives the same prints.
 * @property {number}   framePadding   White frame on top and at the sides (px).
 * @property {number}   chinHeight     Space under the photo, or the caption chin (px).
 * @property {Array<*>} aspects        Photo width ÷ height per item; anything not a positive number counts as square.
 */

/**
 * The options normalized once: lengths non-negative, randomness within 0–1.
 *
 * @typedef {Object} FreePolaroidGeometry
 * @property {number} containerWidth Gallery width (px), over 0.
 * @property {number} gutter         Gap between prints (px).
 * @property {number} randomFactor   0–1.
 * @property {number} layoutSeed     Seed for the variation.
 * @property {number} framePadding   White frame on top and at the sides (px).
 * @property {number} chinHeight     Space under the photo, or the caption chin (px).
 */

/**
 * A row of prints: the items `start` to `end` (exclusive) and the photo
 * height their places share.
 *
 * @typedef {Object} PrintRow
 * @property {number} start       First item index.
 * @property {number} end         Index after the last item.
 * @property {number} photoHeight Photo height of the row's places (px).
 */

/**
 * A print's rect in the section (px).
 *
 * @typedef {Object} PrintBox
 * @property {number} left   From the section's left edge.
 * @property {number} top    From the section's top edge.
 * @property {number} width  Print width, frame included.
 * @property {number} height Print height, frame and chin included.
 */

/**
 * @param {*} value
 * @return {number} The value as a length in px; 0 when it is not a positive number.
 */
function nonNegativeLength(value) {
	return Math.max(0, Number(value) || 0);
}

/**
 * @param {FreePolaroidGeometry} geometry
 * @param {number}               photoHeight Photo height (px).
 * @param {number}               aspect      Photo width ÷ height.
 * @return {number} Width of the print around that photo (px).
 */
function printWidth(geometry, photoHeight, aspect) {
	return photoHeight * aspect + geometry.framePadding * 2;
}

/**
 * @param {FreePolaroidGeometry} geometry
 * @param {number}               photoHeight Photo height (px).
 * @return {number} Height of the print around that photo (px).
 */
function printHeight(geometry, photoHeight) {
	return photoHeight + geometry.framePadding + geometry.chinHeight;
}

/**
 * Smallest photo height a print may have: as tall as the top frame and the
 * chin together, so the photo fills at least half of its print.
 *
 * @param {FreePolaroidGeometry} geometry
 * @return {number} Photo height in px.
 */
function photoHeightFloor(geometry) {
	return geometry.framePadding + geometry.chinHeight;
}

/**
 * Smallest photo height at which a print keeps its photo's orientation.
 *
 * Print width − print height = photo height × (aspect − 1) − (chin − frame),
 * so with a chin taller than the side frames a landscape photo needs a photo
 * height over (chin − frame) ÷ (aspect − 1) for a landscape print (and, with
 * a frame wider than the chin, a portrait photo the mirror of it). Near
 * square that height grows without bound, so callers apply it only where the
 * photo can reach it.
 *
 * @param {FreePolaroidGeometry} geometry
 * @param {number}               aspect   Photo width ÷ height.
 * @return {number} Photo height in px; 0 when every height keeps it.
 */
function orientationFloor(geometry, aspect) {
	const chinExcess = geometry.chinHeight - geometry.framePadding;
	const photoExcess = aspect - 1;
	if (chinExcess * photoExcess <= 0) {
		return 0;
	}
	return chinExcess / photoExcess + ORIENTATION_MARGIN;
}

/**
 * The orientation floor when a photo of this height can keep it, else 0: a
 * near-square photo whose floor lies above its height is left to vary in
 * size rather than pinned to its full place.
 *
 * @param {FreePolaroidGeometry} geometry
 * @param {number}               aspect      Photo width ÷ height.
 * @param {number}               photoHeight Largest photo height on offer (px).
 * @return {number} Photo height in px, at most `photoHeight`; 0 when out of reach.
 */
function reachableOrientationFloor(geometry, aspect, photoHeight) {
	const floor = orientationFloor(geometry, aspect);
	return floor <= photoHeight ? floor : 0;
}

/**
 * @param {*} value
 * @return {number} Aspect ratio within [MIN_ASPECT, MAX_ASPECT].
 */
function normalizeAspect(value) {
	const aspect = Number(value);
	if (!Number.isFinite(aspect) || aspect <= 0) {
		return UNKNOWN_ASPECT;
	}
	return Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect));
}

/**
 * Deterministic value in [0, 1) for one decision of one layout.
 *
 * @param {number} seed
 * @param {string} key
 * @return {number} Value in [0, 1).
 */
function seededFraction(seed, key) {
	// The key leads: djb2 barely moves when only the last characters differ.
	return (hashLayoutSeedString(`${key}|${seed}|`) % 1000003) / 1000003;
}

/**
 * Photo height that makes `count` prints with these aspects fill the width.
 *
 * @param {FreePolaroidGeometry} geometry
 * @param {number}               count
 * @param {number}               aspectSum
 * @return {number} Photo height in px.
 */
function rowFillPhotoHeight(geometry, count, aspectSum) {
	const fixed =
		count * geometry.framePadding * 2 + (count - 1) * geometry.gutter;
	return (geometry.containerWidth - fixed) / aspectSum;
}

/**
 * Whether a row is better off without the next photo: with it, the row's
 * photos would fall below the floor, or further below the plan than they are
 * above it now.
 *
 * @param {number} heightWithNext Row photo height with the next photo (px).
 * @param {number} currentHeight  Row photo height without it (px).
 * @param {number} rowTarget      Planned photo height of the row (px).
 * @param {number} photoFloor     Smallest photo height allowed (px).
 * @return {boolean} True when the row ends before the next photo.
 */
function rowEndsBeforeNext(
	heightWithNext,
	currentHeight,
	rowTarget,
	photoFloor
) {
	if (heightWithNext < photoFloor) {
		return true;
	}
	return (
		heightWithNext < rowTarget &&
		rowTarget / heightWithNext > currentHeight / rowTarget
	);
}

/**
 * Grow a row from `start` while it stays above its plan and the next photo
 * keeps it worth having. The row's floor is the photo floor, raised to the
 * orientation floor of each of its photos that the plan can reach.
 *
 * @param {FreePolaroidGeometry} geometry
 * @param {number[]}             aspects
 * @param {number}               start     First item of the row.
 * @param {number}               rowTarget Planned photo height of the row (px).
 * @return {{ end: number, photoHeight: number }} Index after the row's last item, and the photo height that fills the width.
 */
function extendRow(geometry, aspects, start, rowTarget) {
	const floorFor = (aspect) =>
		reachableOrientationFloor(geometry, aspect, rowTarget);
	let end = start + 1;
	let aspectSum = aspects[start];
	let photoHeight = rowFillPhotoHeight(geometry, 1, aspectSum);
	let rowFloor = Math.max(
		photoHeightFloor(geometry),
		floorFor(aspects[start])
	);
	while (end < aspects.length && photoHeight > rowTarget) {
		const withNext = rowFillPhotoHeight(
			geometry,
			end - start + 1,
			aspectSum + aspects[end]
		);
		const floorWithNext = Math.max(rowFloor, floorFor(aspects[end]));
		if (
			rowEndsBeforeNext(withNext, photoHeight, rowTarget, floorWithNext)
		) {
			break;
		}
		rowFloor = floorWithNext;
		aspectSum += aspects[end];
		photoHeight = withNext;
		end++;
	}
	return { end, photoHeight };
}

/**
 * Split the photos into rows near the planned photo height. A full row is
 * scaled to fill the width; the last row keeps the planned height when it
 * cannot fill it.
 *
 * @param {FreePolaroidGeometry} geometry
 * @param {number[]}             aspects
 * @param {number}               targetHeight Planned photo height (px).
 * @return {PrintRow[]} Rows in item order.
 */
function breakRows(geometry, aspects, targetHeight) {
	const rows = [];
	let start = 0;
	while (start < aspects.length) {
		const jitter =
			geometry.randomFactor *
			ROW_HEIGHT_JITTER *
			(seededFraction(geometry.layoutSeed, `row${rows.length}`) - 0.5);
		const rowTarget = targetHeight * (1 + jitter);
		const { end, photoHeight } = extendRow(
			geometry,
			aspects,
			start,
			rowTarget
		);
		rows.push({
			start,
			end,
			photoHeight: Math.min(photoHeight, rowTarget),
		});
		start = end;
	}
	return rows;
}

/**
 * Width a row's places take at its photo height, gutters included.
 *
 * @param {FreePolaroidGeometry} geometry
 * @param {number[]}             aspects
 * @param {PrintRow}             row
 * @return {number} Row width in px.
 */
function rowWidth(geometry, aspects, row) {
	let width = (row.end - row.start - 1) * geometry.gutter;
	for (let i = row.start; i < row.end; i++) {
		width += printWidth(geometry, row.photoHeight, aspects[i]);
	}
	return width;
}

/**
 * Place the prints of each row, each a little smaller than its place.
 *
 * @param {FreePolaroidGeometry} geometry
 * @param {number[]}             aspects
 * @param {PrintRow[]}           rows
 * @return {{ tiles: PrintBox[], contentHeight: number }} Print rects in item order, and the height they take.
 */
function placePrints(geometry, aspects, rows) {
	const { gutter, layoutSeed, randomFactor } = geometry;
	const photoFloor = photoHeightFloor(geometry);
	const tiles = [];
	let top = 0;
	rows.forEach((row, rowIndex) => {
		const cellHeight = printHeight(geometry, row.photoHeight);
		// A row that cannot fill the width (the last one, or one kept to its
		// plan) is centred.
		let left =
			(geometry.containerWidth - rowWidth(geometry, aspects, row)) / 2;
		for (let i = row.start; i < row.end; i++) {
			const cellWidth = printWidth(geometry, row.photoHeight, aspects[i]);
			const shrink =
				1 -
				randomFactor *
					PRINT_SHRINK *
					seededFraction(layoutSeed, `print${i}`);
			const photoHeight = Math.max(
				row.photoHeight * shrink,
				Math.min(row.photoHeight, photoFloor),
				reachableOrientationFloor(geometry, aspects[i], row.photoHeight)
			);
			const width = printWidth(geometry, photoHeight, aspects[i]);
			const height = printHeight(geometry, photoHeight);
			tiles.push({
				left: left + (cellWidth - width) / 2,
				top:
					top +
					(cellHeight - height) *
						seededFraction(layoutSeed, `drop${i}`),
				width,
				height,
			});
			left += cellWidth + gutter;
		}
		top += cellHeight + (rowIndex < rows.length - 1 ? gutter : 0);
	});
	return { tiles, contentHeight: top };
}

/**
 * Lay out free-size Polaroid prints: rows of prints at each photo's own aspect
 * ratio, with row heights planned so the prints fill about `minHeight`. The
 * section grows past `minHeight` when the photos need more room.
 *
 * @param {FreePolaroidOptions} options
 * @return {{ tiles: PrintBox[], sectionHeight: number }} Print rects in item order, and the section height.
 */
export function packFreePolaroidPrints(options) {
	const minHeight = nonNegativeLength(options.minHeight);
	const containerWidth = Number(options.containerWidth);
	if (options.aspects.length === 0 || !(containerWidth > 0)) {
		return { tiles: [], sectionHeight: minHeight };
	}
	/** @type {FreePolaroidGeometry} */
	const geometry = {
		containerWidth,
		gutter: nonNegativeLength(options.gutter),
		randomFactor: Math.min(
			1,
			Math.max(0, Number(options.randomFactor) || 0)
		),
		layoutSeed: options.layoutSeed,
		framePadding: nonNegativeLength(options.framePadding),
		chinHeight: nonNegativeLength(options.chinHeight),
	};
	const aspects = options.aspects.map(normalizeAspect);
	const layoutAt = (targetHeight) =>
		placePrints(
			geometry,
			aspects,
			breakRows(geometry, aspects, targetHeight)
		);

	const lowest = Math.max(
		MIN_TARGET_PHOTO_HEIGHT,
		photoHeightFloor(geometry)
	);
	let best = layoutAt(lowest);
	let low = lowest;
	// The photo height whose prints are exactly `minHeight` tall.
	let high = Math.max(lowest, minHeight - printHeight(geometry, 0));
	for (let step = 0; step < TARGET_SEARCH_STEPS && high - low > 0.5; step++) {
		const mid = (low + high) / 2;
		const layout = layoutAt(mid);
		if (layout.contentHeight <= minHeight) {
			best = layout;
			low = mid;
		} else {
			high = mid;
		}
	}
	return {
		tiles: best.tiles,
		sectionHeight: Math.max(minHeight, best.contentHeight),
	};
}

/**
 * Photo box inside a print: the print less the side frames, the top frame and
 * the chin. With captions in the chin the chin is a row of the media box, so
 * the same subtraction holds in both modes.
 *
 * @param {{ width: number, height: number }}            print Print size in px.
 * @param {{ framePadding: number, chinHeight: number }} frame Frame and chin in px.
 * @return {{ width: number, height: number }} Photo box in px, never negative.
 */
export function polaroidPrintPhotoSize(print, frame) {
	return {
		width: Math.max(0, print.width - frame.framePadding * 2),
		height: Math.max(
			0,
			print.height - frame.framePadding - frame.chinHeight
		),
	};
}
