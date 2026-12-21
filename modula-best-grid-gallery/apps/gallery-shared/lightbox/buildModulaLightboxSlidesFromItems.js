/**
 * Build Lightbox slides from Redux/bootstrap gallery rows (v2 React path).
 *
 * @package
 */

import { buildLightboxPreviewCaption } from '../utils/buildLightboxPreviewSlides';
import { galleryRowToLightboxImageRow } from '../utils/collectGalleryImageRowsForLightboxPreview';
import { isEmbeddedGalleryItemRow } from '../utils/embeddedGalleryItemKinds';
import { isGalleryItemHiddenFromLightbox } from '../utils/prepareItemData';
import { listRowsShownByLayout } from './lightboxItemPositions';
import { safeItemLink } from '../utils/safeItemLink';
import {
	mergeLightboxCaptionWithExtra,
	resolveCaptionExtraHtmlFromRow,
} from '../utils/lightboxCaptionExtra';
import { resolveGalleryItemImageIdFromRow } from '../utils/resolveGalleryItemImageId';
import {
	buildModulaLightboxVideoPlaybackFields,
	formatVideoPlaybackUrl,
	getItemVideoUrl,
	isVideoGalleryItem,
	resolveItemLightboxVideoFlags,
} from '../video/videoGalleryModel';
import {
	coerceLightboxClickMode,
	galleryUsesFancyboxLightbox,
} from '../utils/resolveGalleryItemLink';

/**
 * @param {unknown} row
 * @param {Object}  [config]
 * @return {boolean}
 */
function isLightboxSlideRow(row, config) {
	if (!row || typeof row !== 'object') {
		return false;
	}
	if (isEmbeddedGalleryItemRow(row)) {
		return false;
	}
	if (isGalleryItemHiddenFromLightbox(row)) {
		return false;
	}
	const mode = coerceLightboxClickMode(
		typeof row.lightbox === 'string' && row.lightbox.trim() !== ''
			? row.lightbox
			: config?.lightbox || 'fancybox'
	);
	if (!galleryUsesFancyboxLightbox(mode)) {
		return false;
	}
	/*
	 * Hybrid: Custom URL tiles navigate away — exclude from lightbox slides
	 * (parity with DOM `.modula-simple-link` filtering).
	 * Lightbox: keep URL tiles in the lightbox (lightbox-first; URL for follow).
	 */
	const itemLink = safeItemLink(row.link);
	if (itemLink && mode === 'lightbox-prefer-url') {
		return false;
	}
	return true;
}

/**
 * @param {unknown[]} items             Gallery rows from the store.
 * @param {Object}    [groupedSettings]
 * @param {Object}    [config]          Flat gallery config (lightbox mode, video).
 * @return {Array<{ src: string, image_id?: string, opts: object }>}
 */
export function buildModulaLightboxSlidesFromItems(
	items,
	groupedSettings,
	config = {}
) {
	if (!Array.isArray(items) || items.length === 0) {
		return [];
	}

	const lightbox = groupedSettings?.lightbox || {};
	const videoSettings = config?.video || {};
	const shownRows = new Set(listRowsShownByLayout(items, config));
	/** @type {Array<{ src: string, image_id?: string, opts: object }>} */
	const slides = [];

	// `catalogIndex` stays the row's place in `items`, so filter in the loop.
	for (const [catalogIndex, sourceRow] of items.entries()) {
		if (
			!shownRows.has(sourceRow) ||
			!isLightboxSlideRow(sourceRow, config)
		) {
			continue;
		}

		const row = galleryRowToLightboxImageRow(sourceRow);
		if (!row?.src && !isVideoGalleryItem(sourceRow)) {
			continue;
		}

		const baseCaption = buildLightboxPreviewCaption(
			row || { title: '', description: '', alt: '' },
			lightbox
		);
		const caption = mergeLightboxCaptionWithExtra(
			baseCaption,
			resolveCaptionExtraHtmlFromRow(sourceRow)
		);
		const imageId = resolveGalleryItemImageIdFromRow(sourceRow, false);
		const imageIdStr = imageId > 0 ? String(imageId) : '';
		const itemUrl = safeItemLink(sourceRow.link);
		const itemTarget = sourceRow.target;
		const openInNewTab =
			itemTarget === 1 || itemTarget === '1' || itemTarget === true;

		const videoUrl = getItemVideoUrl(sourceRow);
		const isVideo = videoUrl !== '';
		const flags = isVideo
			? resolveItemLightboxVideoFlags(sourceRow, videoSettings)
			: { autoplay: false, loop: false };
		/*
		 * Lightbox open is a user gesture — do not force mute for autoplay
		 * (classic Pro only adds autoplay to the embed URL, not muted).
		 */
		const playbackSrc = isVideo
			? formatVideoPlaybackUrl(videoUrl, {
					autoplay: flags.autoplay,
					loop: flags.loop,
					mute: false,
				})
			: row.src;
		const poster = isVideo
			? row?.thumb || row?.src || ''
			: row?.thumb || row?.src || '';
		const videoPlayback = isVideo
			? buildModulaLightboxVideoPlaybackFields(flags, videoUrl)
			: null;

		if (!playbackSrc) {
			continue;
		}

		slides.push({
			src: playbackSrc,
			title: typeof row?.title === 'string' ? row.title : '',
			catalog_index: catalogIndex,
			item_id: String(sourceRow.id ?? ''),
			image_id: imageIdStr,
			/*
			 * Lightbox Video plugin: slide.autoplay ?? Carousel.Video.autoplay.
			 * Always set explicitly on video slides so item overrides win.
			 * Top-level modulaVideoLoop / youtube / vimeo / html5videoTpl survive
			 * Lightbox flatten; opts keep the same flags for our post-open hook.
			 */
			...(videoPlayback
				? {
						autoplay: videoPlayback.autoplay,
						modulaVideoLoop: videoPlayback.modulaVideoLoop,
						...(videoPlayback.youtube
							? { youtube: videoPlayback.youtube }
							: {}),
						...(videoPlayback.vimeo
							? { vimeo: videoPlayback.vimeo }
							: {}),
						...(videoPlayback.html5videoTpl
							? { html5videoTpl: videoPlayback.html5videoTpl }
							: {}),
					}
				: {}),
			opts: {
				caption,
				alt: row?.alt ?? '',
				thumb: poster || playbackSrc,
				...(poster && isVideo ? { poster } : {}),
				image_id: imageIdStr,
				...(videoPlayback
					? {
							modulaVideoAutoplay:
								videoPlayback.modulaVideoAutoplay,
							modulaVideoLoop: videoPlayback.modulaVideoLoop,
						}
					: {}),
				...(itemUrl
					? {
							modulaItemUrl: itemUrl,
							...(openInNewTab
								? { modulaItemUrlTarget: '_blank' }
								: {}),
						}
					: {}),
			},
		});
	}

	return slides;
}
