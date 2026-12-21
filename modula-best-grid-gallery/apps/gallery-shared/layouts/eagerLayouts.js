/**
 * Layout registry — sync components for settings-editor preview.
 * Do not import from the visitor gallery bundle.
 *
 * @package
 */

import { GALLERY_LAYOUT_TYPES } from './layoutTypes';
import CreativeGalleryLayout from './CreativeGalleryLayout';
import JustifiedGridLayout from './JustifiedGridLayout';
import CustomGridLayout from './CustomGridEditorLayout';
import MasonryLayout from './MasonryLayout';
import FitGridLayout from './FitGridLayout';
import UniformGridLayout from './UniformGridLayout';
import PolaroidGalleryLayout from './PolaroidGalleryLayout';
import TemplateLayout from './template/TemplateLayout';
import BaseLayout from './BaseLayout';

/** @type {Record<string, import('react').ComponentType>} */
const eagerByType = {
	'creative-gallery': CreativeGalleryLayout,
	'justified-grid': JustifiedGridLayout,
	'custom-grid': CustomGridLayout,
	grid: MasonryLayout,
	'uniform-grid': UniformGridLayout,
	'fit-grid': FitGridLayout,
	polaroid: PolaroidGalleryLayout,
	template: TemplateLayout,
};

for (const type of GALLERY_LAYOUT_TYPES) {
	if (!eagerByType[type]) {
		throw new Error(`Layout registry: missing eager layout for "${type}"`);
	}
}

/** @type {Record<string, import('react').ComponentType>} */
export const EAGER_LAYOUTS = Object.fromEntries(
	GALLERY_LAYOUT_TYPES.map((type) => [type, eagerByType[type]])
);

/**
 * @param {string} type Gallery layout type from config.
 * @return {import('react').ComponentType}
 */
export function getEagerLayout(type) {
	return EAGER_LAYOUTS[type] ?? BaseLayout;
}

/**
 * @return {string[]} Sorted eager registry keys.
 */
export function listEagerLayoutTypes() {
	return Object.keys(EAGER_LAYOUTS).sort();
}
