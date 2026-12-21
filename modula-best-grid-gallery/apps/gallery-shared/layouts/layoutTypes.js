/**
 * Gallery types that have a layout component in the layout registry.
 *
 * @package
 */

import { DEFAULT_GALLERY_TYPE } from '../constants/galleryLayoutDefaults';

/**
 * Resolve the component type shared by bootstrap loading and rendering.
 *
 * `fallbackToDefaultTypes` comes from the server bootstrap: the presented gallery types
 * no Pro registered, which render as the default type. A config without it (e.g. Pro's
 * album shells) keeps its type.
 *
 * @param {{ type?: string, grid_type?: string, fallbackToDefaultTypes?: string[] }} config
 * @return {string} Available component type.
 */
export function resolveGalleryLayoutType(config) {
	if (
		Array.isArray(config?.fallbackToDefaultTypes) &&
		config.fallbackToDefaultTypes.includes(config.type)
	) {
		return DEFAULT_GALLERY_TYPE;
	}
	const type = config?.type || DEFAULT_GALLERY_TYPE;
	return type === 'grid' && config?.grid_type === 'automatic'
		? 'justified-grid'
		: type;
}

/**
 * Lite's own types. A paid type whose code moved to Pro (Bento, BnB, Story, Parallax masonry, Showcase, Slider, Video, Freeform) is not listed:
 * Pro registers it from outside (./outsideLayouts.js, ADR 0062 part 2).
 *
 * @type {Array<string>}
 */
export const GALLERY_LAYOUT_TYPES = Object.freeze([
	'creative-gallery',
	'justified-grid',
	'custom-grid',
	'grid',
	'uniform-grid',
	'fit-grid',
	'polaroid',
	'template',
]);
