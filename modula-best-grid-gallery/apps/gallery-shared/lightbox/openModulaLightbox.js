/**
 * Vanilla Modula lightbox open pipeline (@modula-lightbox v6, no jQuery).
 *
 * Public callers should prefer `lightboxOpenFacade.js` (bind / open-at-root) or
 * `lightboxOpenFacade.session.js` (open / close / preview patch). This file is
 * the open-pipeline implementation.
 *
 * @package
 */
import { Lightbox } from '../../modula-lightbox/v1/lightbox/lightbox.js';
import { Hash } from '../../modula-lightbox/v1/lightbox/plugins/hash.js';
import {
	dispatchModulaCarouselSelectSlide,
	dispatchModulaFancyboxBeforeOpen,
	dispatchModulaFancyboxEvent,
} from './modulaLightboxEvents';
import {
	applyLightboxPreviewBackgroundColor,
	attachModulaLightboxPreviewDecorativeToolbar,
} from './lightboxPreviewLivePatch';
import {
	applyReducedMotionToFancyboxV6Opts,
	shouldSuppressGalleryMotionFromHost,
} from '../utils/reducedMotion';
import {
	prepareModulaLightboxV1,
	wireModulaLightboxShareToolbarClick,
} from './prepareModulaLightboxV1';
import { normalizeLightboxCaptionHtml } from '../utils/lightboxCaptionExtra';
import { sanitizeCaptionHtml } from '../utils/sanitizeCaptionHtml';
import { safeItemLink } from '../utils/safeItemLink';
import {
	attachModulaLightboxCompactToolbar,
	detachModulaLightboxCompactToolbar,
} from './modulaLightboxCompactToolbar';
import {
	applyModulaLightboxSlideAlt,
	withModulaLightboxSlideAlt,
} from './modulaLightboxSlideAlt';
import { createModulaLightboxCaptionHeight } from './modulaLightboxCaptionHeight';
import { releaseModulaGalleryItemPointerFocusFromContext } from './releaseModulaGalleryItemPointerFocus';
import { bypassUndersizedDecodedImage } from './bypassUndersizedDecodedImage';
import { resolveModulaLightboxOpts } from '../utils/lightboxSettingsToLightboxOpts';
import { readModulaVideoSlideLoop } from '../video/videoGalleryModel';
import { startLightboxSessions } from '../modules/galleryModuleHooks';

export { applyModulaLightboxPreviewPatch } from './lightboxPreviewLivePatch';
export { wireModulaLightboxShareToolbarClick } from './prepareModulaLightboxV1';

/** Allows programmatic teardown; user close stays blocked when editorPreview. */
let programmaticCloseAllowed = false;

/** @type {boolean} */
let fancyboxHashSetupDone = false;

/**
 * Register Lightbox Hash once, for options that carry `Hash: { slug }`: a
 * gallery module may set it (a photo's own link, Pro's since
 * paid-code-to-pro 35), and its chunk compiles no Lightbox of its own.
 */
function ensureFancyboxHashSetup() {
	if (fancyboxHashSetupDone) {
		return;
	}
	Hash.setup(Lightbox);
	fancyboxHashSetupDone = true;
}

/** @type {Object|null} */
let editorPreviewInstance = null;

/** @type {HTMLElement|null} Host element that opened the current visitor lightbox. */
let activeGalleryHostEl = null;

/**
 * @return {Object|null}
 */
export function getModulaLightboxPreviewInstance() {
	if (editorPreviewInstance?.getCarousel?.()) {
		return editorPreviewInstance;
	}
	return null;
}

/**
 * Whether an open Modula lightbox was triggered from within this gallery root.
 *
 * @param {HTMLElement} galleryElement `.modula.modula-gallery` or descendant host.
 * @return {boolean}
 */
export function isModulaLightboxActiveForGalleryElement(galleryElement) {
	if (!activeGalleryHostEl || !(galleryElement instanceof HTMLElement)) {
		return false;
	}
	const galleryRoot =
		galleryElement.closest('.modula.modula-gallery') || galleryElement;
	return (
		galleryRoot.contains(activeGalleryHostEl) ||
		activeGalleryHostEl === galleryElement
	);
}

/**
 * Apply loop / autoplay on HTML5 video in the current Lightbox slide.
 * Prefer unmuted playback (lightbox open is a user gesture); mute only if play() is rejected.
 *
 * @param {Object} fancybox Lightbox instance.
 */
function applyModulaVideoSlideAttrs(fancybox) {
	try {
		const slide = fancybox.getSlide?.() || fancybox.getCarousel?.()?.page;
		const el =
			slide?.el instanceof HTMLElement
				? slide.el
				: fancybox.getContainer?.();
		if (!(el instanceof HTMLElement)) {
			return;
		}
		const videoEl = el.querySelector('video');
		if (!(videoEl instanceof HTMLVideoElement)) {
			return;
		}
		const opts =
			slide?.opts && typeof slide.opts === 'object' ? slide.opts : {};
		videoEl.loop = readModulaVideoSlideLoop(slide);
		if (
			opts.modulaVideoAutoplay === 1 ||
			opts.modulaVideoAutoplay === true ||
			slide?.modulaVideoAutoplay === 1 ||
			slide?.modulaVideoAutoplay === true
		) {
			videoEl.autoplay = true;
			videoEl.muted = false;
			const playAttempt = videoEl.play?.();
			if (playAttempt && typeof playAttempt.catch === 'function') {
				playAttempt.catch(() => {
					videoEl.muted = true;
					videoEl.play()?.catch?.(() => {});
				});
			}
		}
	} catch {
		// ignore
	}
}

/** Lightbox's `CarouselState.Ready`; the const enum is not exported at runtime. */
const CAROUSEL_STATE_READY = 1;

/**
 * Whether a slide whose content just became ready is the one on show. Before
 * the carousel is ready, `Carousel.ready` sets up the opening slide itself.
 *
 * @param {Object} carousel Lightbox v6 Carousel instance.
 * @param {Object} slide    Carousel slide.
 * @return {boolean} True for the current slide of a ready carousel.
 */
function isCurrentSlideOfReadyCarousel(carousel, slide) {
	return (
		carousel?.getState?.() === CAROUSEL_STATE_READY &&
		slide?.index === carousel.getPageIndex?.()
	);
}

/**
 * The sessions of the gallery modules the options carry: started once the
 * carousel is ready, told of each change of slide, stopped at close.
 *
 * @param {Object} fancybox Lightbox instance.
 * @param {Object} v6Opts   Options the lightbox opened with.
 */
function startOrChangeModuleSessions(fancybox, v6Opts) {
	if (fancybox.modulaModuleSessions) {
		fancybox.modulaModuleSessions.change();
		return;
	}
	fancybox.modulaModuleSessions = startLightboxSessions(v6Opts, fancybox);
}

/**
 * @param {Object} fancybox Lightbox instance.
 */
function stopModuleSessions(fancybox) {
	fancybox.modulaModuleSessions?.stop();
	fancybox.modulaModuleSessions = null;
}

/**
 * @param {Array<{ src?: string, caption?: string, thumb?: string, opts?: object }>} links
 * @return {Array<object>}
 */
function sanitizeSlides(links) {
	return links.map((value) => {
		const link = withModulaLightboxSlideAlt(value);
		const imageId =
			link.opts?.image_id ||
			link.opts?.imageId ||
			link.image_id ||
			link.imageId ||
			'';
		if (imageId) {
			link.image_id = String(imageId);
			link.opts = {
				...(link.opts || {}),
				image_id: String(imageId),
			};
		}
		if (typeof link.opts?.caption !== 'undefined') {
			link.caption = normalizeLightboxCaptionHtml(
				sanitizeCaptionHtml(link.opts.caption)
			);
			link.opts = {
				...(link.opts || {}),
				caption: link.caption,
			};
		}
		if (typeof link.opts?.thumb !== 'undefined') {
			link.thumbSrc = link.opts.thumb;
		}
		if (link.thumb && !link.thumbSrc) {
			link.thumbSrc = link.thumb;
		}
		// Guardian distinguishes an image fetch from an explicit browser download.
		// Keep its signed URL and access checks; only mark the download request.
		if (!link.downloadSrc && typeof link.src === 'string') {
			try {
				const url = new URL(link.src, window.location.href);
				if (
					url.origin === window.location.origin &&
					/\/modula-image\/\d+\/?$/.test(url.pathname) &&
					url.searchParams.has('key') &&
					url.searchParams.has('t')
				) {
					url.searchParams.set('dl', '1');
					link.downloadSrc = url.href;
				}
			} catch {
				// Other slide sources retain Lightbox's normal download behavior.
			}
		}
		return link;
	});
}

/**
 * @param {Object} v6Opts
 * @param {Object} context
 * @param {Object} userOn
 * @param          modulaSlides
 * @return {Object}
 */
function buildEventHandlers(v6Opts, context, userOn = {}, modulaSlides = []) {
	const captionHeight = createModulaLightboxCaptionHeight();
	return {
		...userOn,
		init: (fancybox) => {
			fancybox.modulaSlideSources = modulaSlides;
			applyLightboxPreviewBackgroundColor(
				fancybox.getContainer?.(),
				context.previewBackgroundColor
			);
			dispatchModulaFancyboxEvent('init', fancybox);
			if (typeof userOn.init === 'function') {
				userOn.init(fancybox);
			}
		},
		ready: (fancybox) => {
			const container = fancybox.getContainer?.();
			applyLightboxPreviewBackgroundColor(
				container,
				context.previewBackgroundColor
			);
			if (context.editorPreview) {
				attachModulaLightboxPreviewDecorativeToolbar(container);
			}
			dispatchModulaFancyboxEvent('ready', fancybox);
			if (typeof userOn.ready === 'function') {
				userOn.ready(fancybox);
			}
		},
		shouldClose: (fancybox, event) => {
			if (
				context.editorPreview &&
				!programmaticCloseAllowed &&
				event?.preventDefault
			) {
				event.preventDefault();
			}
			if (typeof userOn.shouldClose === 'function') {
				userOn.shouldClose(fancybox, event);
			}
		},
		destroy: (fancybox) => {
			captionHeight.disconnect();
			stopModuleSessions(fancybox);
			detachModulaLightboxCompactToolbar(fancybox);
			if (context.editorPreview) {
				editorPreviewInstance = null;
			}
			activeGalleryHostEl = null;
			releaseModulaGalleryItemPointerFocusFromContext(context);
			dispatchModulaFancyboxEvent('close', fancybox);
			dispatchModulaFancyboxEvent('destroy', fancybox);
			if (typeof userOn.destroy === 'function') {
				userOn.destroy(fancybox);
			}
		},
		// Zoomable gave the image the caption as alt (`modulaLightboxSlideAlt`).
		'Carousel.attachSlideEl': (fancybox, carousel, slide) => {
			applyModulaLightboxSlideAlt(slide);
			captionHeight.attach(slide);
			if (typeof userOn['Carousel.attachSlideEl'] === 'function') {
				userOn['Carousel.attachSlideEl'](fancybox, carousel, slide);
			}
		},
		'Carousel.detachSlideEl': (fancybox, carousel, slide) => {
			captionHeight.detach(slide);
			if (typeof userOn['Carousel.detachSlideEl'] === 'function') {
				userOn['Carousel.detachSlideEl'](fancybox, carousel, slide);
			}
		},
		/*
		 * Lightbox v6 has no `reveal`; a slide's content (a lazily loaded image,
		 * a video) is ready once per slide, current or preloaded. Only the slide
		 * on show is refreshed, so a neighbour preloading leaves it alone.
		 * The document event keeps v5's name for extension listeners.
		 */
		'Carousel.contentReady': (fancybox, carousel, slide) => {
			// The image's size is known now; before, its column was empty.
			captionHeight.refresh(slide);
			if (isCurrentSlideOfReadyCarousel(carousel, slide)) {
				applyModulaVideoSlideAttrs(fancybox);
			}
			dispatchModulaFancyboxEvent('Carousel_reveal', fancybox, slide);
			if (typeof userOn['Carousel.contentReady'] === 'function') {
				userOn['Carousel.contentReady'](fancybox, carousel, slide);
			}
		},
		'Carousel.ready': (fancybox) => {
			queueMicrotask(() => {
				const carousel = fancybox.getCarousel?.();
				carousel?.updateMetrics?.();
			});
			attachModulaLightboxCompactToolbar(fancybox);
			if (context.editorPreview) {
				attachModulaLightboxPreviewDecorativeToolbar(
					fancybox.getContainer?.()
				);
			}
			startOrChangeModuleSessions(fancybox, v6Opts);
			applyModulaVideoSlideAttrs(fancybox);
			dispatchModulaFancyboxEvent('Carousel_ready', fancybox);
			const readyIndex = fancybox.getCarousel()?.getPageIndex?.() ?? 0;
			dispatchModulaCarouselSelectSlide(fancybox, readyIndex, v6Opts);
			if (typeof userOn['Carousel.ready'] === 'function') {
				userOn['Carousel.ready'](fancybox);
			}
		},
		'Carousel.change': (fancybox) => {
			startOrChangeModuleSessions(fancybox, v6Opts);
			applyModulaVideoSlideAttrs(fancybox);
			const index = fancybox.getCarousel()?.getPageIndex?.() ?? 0;
			dispatchModulaFancyboxEvent('Carousel_change', fancybox);
			dispatchModulaCarouselSelectSlide(fancybox, index, v6Opts);
			if (typeof userOn['Carousel.change'] === 'function') {
				userOn['Carousel.change'](fancybox);
			}
			if (typeof userOn['Carousel.selectSlide'] === 'function') {
				userOn['Carousel.selectSlide'](fancybox, 'Carousel.change', {
					index,
				});
			}
		},
		'Carousel.click': (fancybox, _carousel, event) => {
			if (typeof userOn['Carousel.click'] === 'function') {
				userOn['Carousel.click'](fancybox, _carousel, event);
			}
			if (context.editorPreview) {
				return;
			}
			const target = event?.srcEvent?.target ?? event?.target;
			if (!(target instanceof Element)) {
				return;
			}
			if (
				target.closest(
					'.modula-lightbox__button, [data-fancybox-close], .modula-carousel__toolbar, .modula-thumbs, .modula-lightbox__thumbs, a, button, input, textarea, select'
				)
			) {
				return;
			}
			if (
				!target.closest(
					'.modula-panzoom__content, .modula-zoomable, .modula-lightbox__slide, .modula-panzoom'
				)
			) {
				return;
			}

			const pageIndex = fancybox.getCarousel?.()?.getPageIndex?.() ?? 0;
			const sources = Array.isArray(fancybox.modulaSlideSources)
				? fancybox.modulaSlideSources
				: modulaSlides;
			const slide = sources[pageIndex];
			// Slides read the URL from tile markup and item rows; location.assign() would run a javascript: URL.
			const itemUrl = safeItemLink(
				slide?.opts?.modulaItemUrl ?? slide?.modulaItemUrl
			);
			if (itemUrl) {
				const openBlank =
					slide?.opts?.modulaItemUrlTarget === '_blank' ||
					slide?.modulaItemUrlTarget === '_blank';
				if (openBlank) {
					window.open(itemUrl, '_blank', 'noopener,noreferrer');
				} else {
					window.location.assign(itemUrl);
				}
				return;
			}

			if (!v6Opts.modulaCloseOnContentClick) {
				return;
			}
			fancybox.close?.(event?.srcEvent ?? event);
		},
	};
}

/**
 * @param {Array<{ src?: string, caption?: string, thumb?: string, opts?: object }>} links
 * @param {Object}                                                                   lightboxOpts                     Modula lightbox options.
 * @param {number}                                                                   index
 * @param {Object}                                                                   [context]
 * @param {boolean}                                                                  [context.editorPreview]
 * @param {boolean}                                                                  [context.isMobile]
 * @param {string}                                                                   [context.previewBackgroundColor]
 * @param {string}                                                                   [context.shareButtonsJson]
 * @param {boolean}                                                                  [context.openedViaKeyboard]      When false, skip Lightbox placeFocusBack (avoids stuck hover :focus-within).
 * @param {HTMLElement}                                                              [context.triggerEl]              Original activation target, retained across loading and retry.
 * @param {HTMLElement}                                                              [context.galleryHostEl]          Gallery host for hover-state refresh on close.
 * @param {HTMLElement}                                                              [context.clickedTileEl]          Tile that opened the lightbox.
 * @param {Object}                                                                   [context.settings]               Grouped settings — when set, remap wins over lightboxOpts.
 * @param {number}                                                                   [context.galleryId]
 * @param {Object}                                                                   [context.galleryComments]
 * @param {Object}                                                                   [context.metadata]               The gallery payload's metadata, for its modules' hooks.
 * @param {'desktop'|'tablet'|'mobile'}                                              [context.previewViewport]
 * @param {string}                                                                   [context.lightboxChrome]         Chrome id for this open. Not a gallery setting.
 * @param {string}                                                                   [context.galleryName]            Gallery name for the framed top bar.
 * @return {unknown}
 */
export function openModulaLightbox(links, lightboxOpts, index, context = {}) {
	closeModulaLightbox();

	activeGalleryHostEl =
		context.galleryHostEl instanceof HTMLElement
			? context.galleryHostEl
			: null;

	const resolvedLightboxOpts = resolveModulaLightboxOpts({
		settings: context.settings,
		lightboxOpts,
		galleryId: context.galleryId,
		editorPreview: context.editorPreview,
		galleryComments: context.galleryComments,
		metadata: context.metadata,
		previewViewport: context.previewViewport,
		lightboxChrome: context.lightboxChrome,
		galleryName: context.galleryName,
	});

	const sanitized = sanitizeSlides(links);
	// The editor preview is out of scope for the Safari decoded-size workaround.
	const slides = context.editorPreview
		? sanitized
		: bypassUndersizedDecodedImage(sanitized, activeGalleryHostEl);
	let { v6Opts, previewBackgroundColor, runtimeContext, userEventHandlers } =
		prepareModulaLightboxV1(resolvedLightboxOpts, context, {
			startIndex: index,
			slideCount: slides.length,
		});

	/*
	 * Visitor frontend + Interaction “No animation…” + OS reduce: Lightbox mounts
	 * outside the gallery root, so kill open/close / slide motion here (not only CSS).
	 */
	if (
		!context.editorPreview &&
		shouldSuppressGalleryMotionFromHost(activeGalleryHostEl)
	) {
		v6Opts = applyReducedMotionToFancyboxV6Opts(v6Opts);
	}

	// Mouse-opened tiles use :focus-within hover styles; refocusing the link on close
	// leaves the hover effect stuck until the user clicks elsewhere.
	if (!context.editorPreview && context.openedViaKeyboard === false) {
		v6Opts.placeFocusBack = false;
	}
	if (!context.editorPreview && context.triggerEl instanceof HTMLElement) {
		v6Opts.triggerEl = context.triggerEl;
	}

	if (v6Opts.Hash && v6Opts.Hash !== false) {
		ensureFancyboxHashSetup();
	}

	v6Opts.on = buildEventHandlers(
		v6Opts,
		runtimeContext,
		userEventHandlers,
		slides
	);

	wireModulaLightboxShareToolbarClick(v6Opts, runtimeContext);

	dispatchModulaFancyboxBeforeOpen(slides, v6Opts, v6Opts.startIndex);

	const instance = Lightbox.show(slides, v6Opts);
	if (Boolean(context.editorPreview) && instance) {
		editorPreviewInstance = instance;
	}
	applyLightboxPreviewBackgroundColor(
		instance?.getContainer?.(),
		previewBackgroundColor
	);
	return instance;
}

export function closeModulaLightbox() {
	editorPreviewInstance = null;
	activeGalleryHostEl = null;
	programmaticCloseAllowed = true;
	try {
		Lightbox.close(true);
	} finally {
		programmaticCloseAllowed = false;
	}
}

export { Lightbox };

if (typeof window !== 'undefined') {
	window.ModulaLightbox = Lightbox;
	// Backward compatibility for extensions that read the old global.
	window.ModulaFancybox = Lightbox;
}
