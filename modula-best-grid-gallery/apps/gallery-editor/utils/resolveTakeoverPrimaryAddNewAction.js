/**
 * Primary Add images click for takeover preview chrome. A bound gallery whose
 * images cannot be added (no Pro, no right, bind target missing) starts a
 * content block; video galleries use the video library picker.
 */

import { resolveBoundGalleryAddPolicy } from './boundGalleryChromePolicy';

/**
 * @param {{
 *   boundSummary?: import('./boundGalleryChromePolicy').BoundGallerySummary|null,
 *   galleryType?: string,
 * }} [args]
 * @return {'content-block'|'video-library'|'library'} What the primary Add does.
 */
export function resolveTakeoverPrimaryAddNewAction({
	boundSummary = null,
	galleryType = '',
} = {}) {
	const { primaryAction } = resolveBoundGalleryAddPolicy(boundSummary);
	if (primaryAction === 'content-block') {
		return 'content-block';
	}
	if (galleryType === 'video') {
		return 'video-library';
	}
	return 'library';
}
