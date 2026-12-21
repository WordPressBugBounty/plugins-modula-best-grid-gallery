import { __ } from '@wordpress/i18n';

/**
 * The editor choice modal's opening paragraph. Only opening an existing
 * gallery in the new editor makes a copy; creating a gallery or an album
 * starts from nothing, so saying "a copy will be created" there is wrong.
 *
 * @param {'open'|'create'|'create-album'} mode The modal's mode.
 * @return {string} The lede text for that mode.
 */
export function editorChoiceLede(mode) {
	if ('open' === mode) {
		return __(
			'Faster to move through, easier to understand, better organised. By opting for the new editor, a copy of your gallery will be created so you can safely test out the editor without disrupting your live gallery.',
			'modula-best-grid-gallery'
		);
	}

	if ('create-album' === mode) {
		return __(
			'Faster to move through, easier to understand, better organised. Choose the editor your new album opens in.',
			'modula-best-grid-gallery'
		);
	}

	return __(
		'Faster to move through, easier to understand, better organised. Choose the editor your new gallery opens in.',
		'modula-best-grid-gallery'
	);
}
