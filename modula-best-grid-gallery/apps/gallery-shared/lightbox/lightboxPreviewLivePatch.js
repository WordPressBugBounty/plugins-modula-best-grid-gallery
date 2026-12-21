/**
 * Live lightbox preview updates without full Lightbox teardown.
 *
 * @package
 */
import { lightboxOptionsWithoutSessions } from '../modules/galleryModuleHooks';
import { isLightboxToggleOn } from '../utils/lightboxSettingsToLightboxOpts';
import {
	prepareModulaLightboxV1,
	wireModulaLightboxShareToolbarClick,
} from './prepareModulaLightboxV1';
import {
	attachModulaLightboxCompactToolbar,
	detachModulaLightboxCompactToolbar,
} from './modulaLightboxCompactToolbar';

const PREVIEW_INTERACTIVE_TOOLBAR_SELECTOR = '[data-fancybox-toggle-thumbs]';

/**
 * The lightbox options as text, for change detection. Functions are left out,
 * and so are the gallery modules' sessions: what a module changes in the
 * preview is already in the options it returned.
 *
 * @param {Object} lightboxOpts Lightbox v6 options.
 * @return {string} Signature.
 */
export function getLightboxPreviewOptionsSignature(lightboxOpts) {
	return JSON.stringify(
		lightboxOptionsWithoutSessions(lightboxOpts),
		(_key, value) => (typeof value === 'function' ? undefined : value)
	);
}

/**
 * Stable toolbar shape for preview reopen / patch guards.
 *
 * @param {object|null|undefined} carouselOpts Lightbox v6 `Carousel` options.
 * @return {string}
 */
export function getLightboxCarouselToolbarSignature(carouselOpts) {
	const toolbar = carouselOpts?.Toolbar;
	if (!toolbar || typeof toolbar !== 'object') {
		return JSON.stringify({ enabled: false, left: [], right: [] });
	}
	return JSON.stringify({
		enabled: Boolean(toolbar.enabled),
		left: Array.isArray(toolbar.display?.left) ? toolbar.display.left : [],
		right: Array.isArray(toolbar.display?.right)
			? toolbar.display.right
			: [],
	});
}

/**
 * The slides' captions as the lightbox draws them: through `formatCaption`
 * when a gallery module sets one (Pro's EXIF line, paid-code-to-pro 34), so a
 * change to what it adds reopens the preview as a caption change does.
 *
 * @param {Array<{ opts?: { caption?: string } }>} slides       Preview slides.
 * @param {object|null|undefined}                  carouselOpts Lightbox v6 `Carousel` options.
 * @return {string} Signature; empty without `formatCaption`.
 */
export function getLightboxPreviewCaptionSignature(slides, carouselOpts) {
	const formatCaption = carouselOpts?.formatCaption;
	if (typeof formatCaption !== 'function') {
		return '';
	}
	return JSON.stringify(
		(slides || []).map((slide) =>
			String(
				formatCaption(null, {
					...slide,
					caption: slide.opts?.caption ?? '',
				}) ?? ''
			)
		)
	);
}

/**
 * Lightbox keeps slide-level close buttons when Carousel.Toolbar is reInit'd live but
 * top-level closeButton is left stale (e.g. was "auto"). Modula never uses slide close.
 *
 * @param {Object|null|undefined} instance
 * @param {boolean|false|'auto'}                                                              closeButton
 */
function syncFancyboxSlideCloseButton(instance, closeButton) {
	const fancyboxOptions = instance?.getOptions?.();
	if (fancyboxOptions) {
		fancyboxOptions.closeButton = closeButton;
	}

	const container = instance?.getContainer?.();
	if (!(container instanceof HTMLElement)) {
		return;
	}

	container
		.querySelectorAll(
			'.modula-lightbox__slide .is-close-button, .modula-lightbox__slide [data-fancybox-close]'
		)
		.forEach((node) => {
			node.remove();
		});
	container
		.querySelectorAll('.modula-lightbox__slide.has-close-btn')
		.forEach((slide) => {
			slide.classList.remove('has-close-btn');
		});
}

/**
 * Toolbar buttons in the settings-editor preview are visual only (except thumbs toggle).
 *
 * @param {HTMLElement|null|undefined} container
 */
export function attachModulaLightboxPreviewDecorativeToolbar(container) {
	if (!(container instanceof HTMLElement)) {
		return;
	}
	if (container.dataset.modulaPreviewToolbarGuard === '1') {
		return;
	}
	container.dataset.modulaPreviewToolbarGuard = '1';

	container.addEventListener(
		'click',
		(event) => {
			const target = event.target;
			if (!(target instanceof Element)) {
				return;
			}

			const control = target.closest(
				'.modula-carousel__toolbar .modula-lightbox__button, .modula-carousel__toolbar a.modula-lightbox__button'
			);
			if (!(control instanceof HTMLElement)) {
				return;
			}

			if (
				control.matches(PREVIEW_INTERACTIVE_TOOLBAR_SELECTOR) ||
				control.querySelector(PREVIEW_INTERACTIVE_TOOLBAR_SELECTOR) ||
				control.matches('[data-modula-toolbar-more]') ||
				control.closest('.modula-lightbox-toolbar-overflow')
			) {
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
		},
		true
	);
}

/**
 * Settings that change DOM template / slide list and require a full reopen.
 *
 * @param {Array<{ src?: string, caption?: string, thumb?: string, thumbSrc?: string }>} slides
 * @param {Object}                                                                       groupedSettings
 * @param {'desktop'|'tablet'|'mobile'}                                                  previewViewport
 * @return {string}
 */
export function getLightboxPreviewStructuralSignature(
	slides,
	groupedSettings,
	previewViewport
) {
	const lightbox = groupedSettings?.lightbox || {};
	const thumbsPosition = lightbox.thumbsPosition || 'bottom';
	const sidebarThumbsLayout =
		thumbsPosition !== 'bottom' &&
		previewViewport !== 'mobile' &&
		(isLightboxToggleOn(lightbox.thumbs) ||
			isLightboxToggleOn(lightbox.showThumbnails));
	const commentsEnabled = isLightboxToggleOn(
		groupedSettings?.comments?.commentStatus
	);

	return JSON.stringify({
		slides: (slides || []).map((slide) => ({
			src: slide.src || '',
			caption: slide.opts?.caption ?? slide.caption ?? '',
			thumb: slide.opts?.thumb ?? slide.thumbSrc ?? slide.thumb ?? '',
		})),
		previewViewport,
		commentsEnabled,
		showTitle: isLightboxToggleOn(lightbox.showTitle),
		showCaption: isLightboxToggleOn(lightbox.showCaption),
		thumbsPosition,
		thumbsLayout: commentsEnabled
			? sidebarThumbsLayout
				? `comments-sidebar-${thumbsPosition}`
				: 'comments-bottom-modern'
			: sidebarThumbsLayout
				? `sidebar-${thumbsPosition}`
				: 'bottom-modern',
		lightboxZoom: isLightboxToggleOn(lightbox.zoom),
		lightboxDownload: isLightboxToggleOn(lightbox.download),
		lightboxShare: isLightboxToggleOn(lightbox.share),
		lightboxInfobar: isLightboxToggleOn(lightbox.infobar),
		lightboxFullscreen: isLightboxToggleOn(lightbox.enableFullscreen),
		lightboxSlideshow: isLightboxToggleOn(
			groupedSettings?.slideshow?.enableSlideshow
		),
		// Pro's slideshow session reads it from the settings; no option carries it.
		slideshowPauseOnHover: isLightboxToggleOn(
			groupedSettings?.slideshow?.pauseOnHover
		),
		lightboxDownloadAll: isLightboxToggleOn(lightbox.downloadAllButton),
		thumbsToolbar: isLightboxToggleOn(lightbox.thumbs),
		showThumbnails: isLightboxToggleOn(lightbox.showThumbnails),
		loopLightbox: isLightboxToggleOn(lightbox.loop),
		toolbarEnabled: isLightboxToggleOn(lightbox.toolbar),
		showClose: isLightboxToggleOn(lightbox.close),
		// Top-level Lightbox opts (wheel / backdropClick / click close) need a reopen.
		wheelNavigation: true,
		closeOnContentClick: isLightboxToggleOn(lightbox.clickSlide),
		// A lightbox chrome change has to reopen, not patch.
		chrome: typeof lightbox.chrome === 'string' ? lightbox.chrome : '',
	});
}

/**
 * @param {HTMLElement|null|undefined} container
 * @param {string}                     backgroundColor
 */
export function applyLightboxPreviewBackgroundColor(
	container,
	backgroundColor
) {
	if (!container || !backgroundColor) {
		return;
	}
	container.style.setProperty(
		'--modula-lightbox-backdrop-bg',
		backgroundColor
	);
	container.style.setProperty('--modula-lightbox-bg', backgroundColor);
	container.style.setProperty('--modula-lightbox-opacity', '1');
	container.style.setProperty('--fancybox-backdrop-bg', backgroundColor);
	container.style.setProperty('--fancybox-bg', backgroundColor);
	container.style.setProperty('--fancybox-opacity', '1');
	const backdrop = container.querySelector('.modula-lightbox__backdrop');
	if (backdrop instanceof HTMLElement) {
		backdrop.style.background = backgroundColor;
		backdrop.style.opacity = '1';
	}
}

/**
 * @param {Object|null|undefined} instance
 * @param {Object}                                                                            lightboxOpts
 * @param {Object}                                                                            [context]
 * @param {boolean}                                                                           [context.editorPreview]
 * @param {boolean}                                                                           [context.isMobile]
 * @param {string}                                                                            [context.previewBackgroundColor]
 * @param {string}                                                                            [context.previewViewport]
 * @param {string}                                                                            [context.shareButtonsJson]
 * @return {boolean}
 */
export function applyModulaLightboxPreviewPatch(
	instance,
	lightboxOpts,
	context = {}
) {
	const carousel = instance?.getCarousel?.();
	if (!carousel) {
		return false;
	}

	const slideCount =
		typeof context.slideCount === 'number'
			? context.slideCount
			: (carousel.getSlides?.() || []).filter(
					(slide) => slide && !slide.isClone
				).length;

	const container = instance.getContainer?.();
	if (!container?.isConnected) {
		return false;
	}

	const { v6Opts, previewBackgroundColor, runtimeContext } =
		prepareModulaLightboxV1(lightboxOpts, context, { slideCount });

	applyLightboxPreviewBackgroundColor(container, previewBackgroundColor);

	syncFancyboxSlideCloseButton(instance, v6Opts.closeButton ?? false);

	const nextToolbarSignature = getLightboxCarouselToolbarSignature(
		v6Opts.Carousel
	);
	const currentToolbarSignature = getLightboxCarouselToolbarSignature(
		carousel.getOptions?.()
	);
	if (nextToolbarSignature !== currentToolbarSignature) {
		return false;
	}

	detachModulaLightboxCompactToolbar(instance);

	if (v6Opts.Carousel) {
		wireModulaLightboxShareToolbarClick(v6Opts, runtimeContext);
		carousel.reInit(v6Opts.Carousel);
	} else {
		wireModulaLightboxShareToolbarClick(v6Opts, runtimeContext);
	}

	queueMicrotask(() => {
		syncFancyboxSlideCloseButton(instance, v6Opts.closeButton ?? false);
		attachModulaLightboxCompactToolbar(instance);
	});

	const showOnStart = Boolean(v6Opts.Carousel?.Thumbs?.showOnStart);
	const thumbsPlugin = carousel.getPlugins?.()?.Thumbs;
	const thumbsEl = thumbsPlugin?.getContainer?.();
	if (thumbsEl) {
		thumbsEl.classList.toggle('is-hidden', !showOnStart);
	}

	if (context.editorPreview) {
		attachModulaLightboxPreviewDecorativeToolbar(container);
	}

	return true;
}
