/**
 * Internal dependencies
 */
import Edit from './components/edit';
import icons from './utils/icons';
// import style from '../scss/modula-gutenberg.scss';

/**
 * WordPress dependencies
 */
const { __ } = wp.i18n;
const { registerBlockType } = wp.blocks;

class ModulaGutenberg {
	constructor() {
		this.registerBlock();
	}

	registerBlock() {
		this.blockName = 'modula/gallery';

		// WordPress saves every attribute declared here in the page content. What
		// the editor fetches (photos, settings, loading status) must stay
		// undeclared: it then lives on the block only while the page is open.
		this.blockAttributes = {
			id: {
				type: 'number',
				default: 0,
			},
			galleryType: {
				type: 'string',
				default: 'none',
			},
			proInstalled: {
				type: 'boolean',
				default: 'true' === modulaVars.proInstalled,
			},
		};

		registerBlockType(this.blockName, {
			title: modulaVars.gutenbergTitle,
			icon: icons.modula,
			description: __(
				'Make your galleries stand out.',
				'modula-best-grid-gallery'
			),
			keywords: [
				__('gallery', 'modula-best-grid-gallery'),
				__('modula', 'modula-best-grid-gallery'),
				__('images', 'modula-best-grid-gallery'),
			],
			category: 'common',
			supports: {
				align: true,
				customClassName: false,
			},
			attributes: this.blockAttributes,
			// getEditWrapperProps() {
			// 	return {
			// 		'data-align': 'full'
			// 	};
			// },
			edit: Edit,
			save() {
				// Rendering in PHP
				return null;
			},
		});
	}
}

const modulaGutenberg = new ModulaGutenberg();
