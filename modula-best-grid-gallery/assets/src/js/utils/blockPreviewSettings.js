import { clampUniformGridColumnCount } from '../../../../apps/gallery-shared/utils/uniformGridColumns';

/** Preview-only type: a plain grid of thumbnails, drawn without a layout script. */
export const THUMBNAILS_TYPE = 'thumbnails';

/**
 * Types the preview draws as stored: the three `jquery-modula.js` lays out, and
 * the two that have their own markup in `ModulaGallery`.
 */
const DRAWN_AS_STORED = [
	'creative-gallery',
	'custom-grid',
	'grid',
	'slider',
	'bnb',
];

/**
 * @param {Object} settings Flat gallery settings.
 * @return {Object} The same gallery as a column grid.
 */
function toColumnGrid(settings) {
	return {
		...settings,
		type: 'grid',
		grid_type: String(clampUniformGridColumnCount(settings.grid_type)),
	};
}

// New editor types that a type the layout script knows can stand in for.
const STAND_INS = new Map([
	[
		'justified-grid',
		(settings) => ({ ...settings, type: 'grid', grid_type: 'automatic' }),
	],
	['uniform-grid', toColumnGrid],
	['fit-grid', toColumnGrid],
]);

/**
 * Turn a gallery's settings into what the block's editor preview can draw.
 *
 * The preview uses the classic layout script, which lays out nothing for a type
 * it does not know and leaves every photo at 0,0. Such a type gets the
 * thumbnail grid instead.
 *
 * @param {Object|undefined} settings Flat gallery settings, as the REST API returns them.
 * @return {Object|undefined} Settings with a type the preview draws.
 */
export function getBlockPreviewSettings(settings) {
	if (!settings?.type || DRAWN_AS_STORED.includes(settings.type)) {
		return settings;
	}

	const standIn = STAND_INS.get(settings.type);

	return standIn ? standIn(settings) : { ...settings, type: THUMBNAILS_TYPE };
}
