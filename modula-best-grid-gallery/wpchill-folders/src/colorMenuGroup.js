/**
 * The Color group of a row's ⋮ menu (media folders and collections): one row
 * of swatches, the palette in its order, the row's colour chosen. Pure: the
 * menu component draws it.
 */
import { __ } from '@wordpress/i18n';
import { folderColors } from './foldersEntitlement';

/**
 * @typedef {Object} ColorSwatchEntry
 * @property {string}   key      Unique in the menu (`color:#d63638`, `color:default`).
 * @property {string}   label    The colour's name, the swatch's accessible name.
 * @property {string}   swatch   Hex code; empty for the default colour.
 * @property {boolean}  checked  The row has this colour.
 * @property {Function} onSelect Applies it.
 */

/**
 * @param {Object}   args
 * @param {string}   [args.current]     The row's colour; empty or missing for none.
 * @param {Function} args.choose        Receives the hex code, or '' for the default.
 * @param {boolean}  args.offersDefault Add "Default color" last (it clears the colour).
 * @return {{ label: string, layout: 'swatches', items: ColorSwatchEntry[] }} Color group.
 */
export function colorMenuGroup({ current, choose, offersDefault }) {
	const chosen = typeof current === 'string' ? current.toLowerCase() : '';
	const swatches = folderColors().map(({ color, name }) => ({
		key: `color:${color}`,
		label: name,
		swatch: color,
		checked: chosen === color.toLowerCase(),
		onSelect: () => choose(color),
	}));
	if (offersDefault) {
		swatches.push({
			key: 'color:default',
			label: __('Default color', 'modula-best-grid-gallery'),
			swatch: '',
			checked: chosen === '',
			onSelect: () => choose(''),
		});
	}
	return {
		label: __('Color', 'modula-best-grid-gallery'),
		layout: 'swatches',
		items: swatches,
	};
}
