/**
 * Images on the live canvas whose file is on storage (a bucket), for the
 * notes on settings those images do not follow (form-rules
 * `{ "fact": "galleryStorageImageCount" }`; offload-audit ticket 17). The
 * editor bootstrap and the item-rows route flag such items `onStorage`.
 */
import { getGalleryPreviewReduxStore } from '../utils/previewReduxStoreRef';

/**
 * @param {unknown} items Preview `items.items`.
 * @return {number} Items flagged as on storage.
 */
export function countGalleryStorageImages(items) {
	if (!Array.isArray(items)) {
		return 0;
	}
	return items.filter((row) => row?.onStorage === true).length;
}

/**
 * Reads the preview store directly so field visibility needs no extra
 * argument; components that show such fields re-render on item changes
 * through `useLiveGalleryStorageImageCount`.
 *
 * @return {number} Images on storage on the canvas; 0 before the preview store registers, so a note stays hidden.
 */
export function getLiveGalleryStorageImageCount() {
	const store = getGalleryPreviewReduxStore();
	if (!store) {
		return 0;
	}
	return countGalleryStorageImages(store.getState().items?.items);
}
