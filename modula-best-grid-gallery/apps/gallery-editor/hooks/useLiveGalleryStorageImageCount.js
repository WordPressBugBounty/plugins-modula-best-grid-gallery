import { countGalleryStorageImages } from '../logic/liveGalleryStorageImageCount';
import { usePreviewReduxStoreItems } from './usePreviewReduxStoreItems';

/**
 * Images on storage on the live canvas. Settings views that evaluate form
 * rules call it so a `galleryStorageImageCount` rule, and a note that says
 * the count, follow images being added, replaced or removed.
 *
 * @return {number} Images on storage on the canvas (0 before the preview store registers).
 */
export function useLiveGalleryStorageImageCount() {
	return countGalleryStorageImages(usePreviewReduxStoreItems());
}
