/**
 * Which tiles of the editor preview offer Remove: the one rule behind the
 * hover trash and the selected tile's toolbar.
 *
 * @package
 */

import { isTemplateProtectedEmbeddedRow } from '../layouts/template/templateDefinitions';
import {
	isContentBlockGalleryItemRow,
	isEmbeddedGalleryItemRow,
} from './embeddedGalleryItemKinds';

/**
 * Images and videos can be removed from their tile, and so can a content
 * block the user added. A template's own content slot cannot (the layout
 * would seed it again), and the other embedded kinds are removed elsewhere.
 *
 * @param {unknown}               row         Catalog row of the tile.
 * @param {string|undefined|null} galleryType `general.type`.
 * @return {boolean} Whether the tile offers Remove.
 */
export function canRemovePreviewItemFromTile(row, galleryType) {
	if (!row || typeof row !== 'object') {
		return false;
	}
	if (!isEmbeddedGalleryItemRow(row)) {
		return true;
	}
	return (
		isContentBlockGalleryItemRow(row) &&
		!isTemplateProtectedEmbeddedRow(row, galleryType)
	);
}
