/**
 * Open the classic gallery's lightbox with the generation-6 library.
 *
 * The classic page still builds Lightbox 5-shaped options (top-level
 * `Thumbs`, `Toolbar`, `Html`). Generation 6 reads those plugins from
 * `Carousel`.
 *
 * @package
 */

import { Lightbox } from '../modula-lightbox/v1/lightbox/lightbox.js';
import { Hash } from '../modula-lightbox/v1/lightbox/plugins/hash.js';
import { isPlainObject } from '../modula-lightbox/v1/utils/isPlainObject.js';
import { finalizeLightboxV1Runtime } from '../gallery-shared/lightbox/buildLightboxV1Opts.js';
import { createModulaLightboxCaptionHeight } from '../gallery-shared/lightbox/modulaLightboxCaptionHeight.js';

const CAROUSEL_PLUGIN_KEYS = [
	'Thumbs',
	'Toolbar',
	'Html',
	'Fullscreen',
	'Video',
];

/**
 * Toolbar buttons that generation 6 knows under another name than
 * Lightbox 5. A name the toolbar does not know is left out without an error.
 */
const TOOLBAR_NAMES_V6 = new Map([
	['slideshow', 'autoplay'],
	['infobar', 'counter'],
]);

/**
 * On the lightbox's container, for the shared lightbox styles
 * (_modula-lightbox-v1.scss). Lite's classic shortcode and Pro's albums and
 * link shortcode give only the older `modula-fancybox-container`.
 */
const LIGHTBOX_INSTANCE_CLASS = 'modula-lightbox-instance';

/**
 * On the lightbox's container, for the styles that only the classic lightbox
 * has (classic-lightbox.scss).
 */
const CLASSIC_LIGHTBOX_CLASS = 'modula-classic-lightbox';

/**
 * @param {string|undefined} mainClass The page's classes for the container.
 * @return {string} With the classes the styles need, each once.
 */
function classicMainClass(mainClass = '') {
	const names = mainClass.split(/\s+/).filter(Boolean);
	return [
		...new Set([...names, LIGHTBOX_INSTANCE_CLASS, CLASSIC_LIGHTBOX_CLASS]),
	].join(' ');
}

/**
 * Generation-6 events that Lightbox 5 reported as `Carousel.selectSlide`.
 */
const SELECT_SLIDE_EVENTS = ['Carousel.ready', 'Carousel.change'];

/**
 * The image of a slide. Panzoom keeps a copy of it beside it, as the
 * placeholder while it loads.
 */
const SLIDE_IMAGE_SELECTOR = 'img.modula-panzoom__content:not(.is-clone)';

/**
 * A slide's image or video, with whatever is drawn inside it: what
 * Lightbox 5 called the slide's content. The caption is beside it.
 */
const SLIDE_CONTENT_SELECTOR =
	'.modula-lightbox__slide > :not(.modula-lightbox__caption)';

const captionElements = new WeakMap();

/**
 * The caption of a classic slide, as the element Lightbox 5 drew.
 *
 * Generation 6 draws a caption in `div.modula-lightbox__caption`. Lightbox 5 drew
 * `div.modula-lightbox__caption`, which Modula Pro, the inline caption styles and
 * site styles select. The carousel takes an element with the class
 * `modula-lightbox__caption` as the caption element itself, so this one has both classes.
 * The slide keeps its caption as a string: the image's alternative text and
 * the share dialog read it.
 *
 * @param {Object|null} _carousel Carousel instance; the option's first argument.
 * @param {Object}      slide     Slide whose `caption` the classic wrapper sanitized.
 * @return {HTMLElement|undefined} Nothing for a slide without a caption.
 */
export function classicCaptionElement(_carousel, slide) {
	const caption = slide?.caption;
	if (typeof caption !== 'string' || caption === '') {
		return undefined;
	}

	let captionElement = captionElements.get(slide);
	if (!captionElement) {
		captionElement = document.createElement('div');
		captionElement.className =
			'modula-lightbox__caption f-caption fancybox__caption';
		captionElement.innerHTML = caption;
		captionElements.set(slide, captionElement);
	}
	return captionElement;
}

/**
 * @param {Object|undefined} toolbar Lightbox 5 `Toolbar` option.
 * @return {Object|undefined} The option with generation-6 button names.
 */
function classicToolbarToV6(toolbar) {
	if (!toolbar?.display) {
		return toolbar;
	}

	const display = {};
	Object.keys(toolbar.display).forEach((column) => {
		const entries = toolbar.display[column];
		display[column] = Array.isArray(entries)
			? entries.map((entry) => TOOLBAR_NAMES_V6.get(entry) ?? entry)
			: entries;
	});
	return { ...toolbar, display };
}

/**
 * The caption without its tags, as Lightbox 5 wrote it in the image's `alt`.
 * Generation 6 falls back to the caption as it is, markup included.
 *
 * @param {unknown} caption Sanitized caption HTML.
 * @return {string|undefined} Nothing for a slide without a caption.
 */
function captionAsAltText(caption) {
	if (typeof caption !== 'string' || caption === '') {
		return undefined;
	}
	return caption.replace(/<[^>]+>/gi, '').substring(0, 1000);
}

/**
 * @param {Array<Object>} links Slides from the classic gallery script.
 * @return {Array<Object>} The slides as generation 6 reads them.
 */
export function classicSlides(links) {
	return (Array.isArray(links) ? links : []).map((link) => {
		const item = link || {};
		const itemOpts = item.opts || {};
		const thumbSrc = item.thumb || item.thumbSrc || itemOpts.thumb;
		const slide = {
			src: item.src,
			// Only the caption the classic wrapper sanitized, as Lightbox 5
			// read it. `opts.caption` is the raw value.
			caption: item.caption,
			thumbSrc,
			// Lightbox 5 showed a video's thumbnail until it played.
			// Generation 6 reads the poster from `poster` or `thumb`.
			poster: item.poster || thumbSrc,
			alt: itemOpts.alt || captionAsAltText(item.caption),
			opts: itemOpts,
		};

		if (item.html) {
			slide.html = item.html;
		} else if (item.type === 'html' && item.src) {
			slide.html = item.src;
		}
		if (item.width) {
			slide.width = item.width;
		}
		if (item.height) {
			slide.height = item.height;
		}
		return slide;
	});
}

/**
 * @param {Object}   handlers  `on` map.
 * @param {string}   eventName Generation-6 event.
 * @param {Function} listener  Runs after the listener the map already has.
 * @return {Object} A new map.
 */
function listenAfter(handlers, eventName, listener) {
	const previous = handlers[eventName];
	return {
		...handlers,
		[eventName]: (...args) => {
			if (typeof previous === 'function') {
				previous(...args);
			}
			listener(...args);
		},
	};
}

/**
 * Run a Lightbox 5 `Carousel.selectSlide` listener for the slide the
 * lightbox opens on and for each slide it moves to. Generation 6 reports
 * the first as `Carousel.ready` and the others as `Carousel.change`.
 *
 * @param {Object} handlers `on` map from the classic page.
 * @return {Object} The map; a new one when it has such a listener.
 */
function bridgeSelectSlide(handlers) {
	const selectSlide = handlers['Carousel.selectSlide'];
	if (typeof selectSlide !== 'function') {
		return handlers;
	}

	return SELECT_SLIDE_EVENTS.reduce(
		(bridged, eventName) =>
			listenAfter(bridged, eventName, (fancybox) => {
				const index = fancybox.getCarousel?.().getPageIndex?.() ?? 0;
				selectSlide(fancybox, eventName, { index });
			}),
		handlers
	);
}

/**
 * @param {Object} slide Generation-6 slide.
 * @return {HTMLImageElement|undefined} The slide's image once it has loaded.
 */
function loadedSlideImage(slide) {
	const image = slide.el?.querySelector(SLIDE_IMAGE_SELECTOR);
	return image?.complete && image.naturalWidth > 0 ? image : undefined;
}

/**
 * Give a slide the `imageEl` Lightbox 5 had, which Modula Pro's hover zoom
 * reads. It is empty until the image has loaded: the zoom starts on the
 * element it is handed and asks again while it gets none.
 *
 * @param {Object} _fancybox Lightbox instance.
 * @param {Object} _carousel Carousel instance.
 * @param {Object} slide     Slide the carousel has just made.
 */
function exposeSlideImage(_fancybox, _carousel, slide) {
	if (!slide || 'imageEl' in slide) {
		return;
	}
	Object.defineProperty(slide, 'imageEl', {
		configurable: true,
		get: () => loadedSlideImage(slide),
	});
}

/**
 * Report the slide on show as `Carousel.reveal` when its content is ready,
 * as the shared lightbox does: generation 6 has no `reveal`, and a classic
 * extension that found no image at `Carousel.change` waits for it.
 *
 * @param {Object} _fancybox Lightbox instance.
 * @param {Object} carousel  Carousel instance.
 * @param {Object} slide     Slide whose content is ready.
 */
function revealSlideOnShow(_fancybox, carousel, slide) {
	if (slide && slide.index === carousel?.getPageIndex?.()) {
		carousel.emit('reveal', slide);
	}
}

/**
 * Keep the caption height of each slide measured, as the shared lightbox
 * does. Its stylesheet sizes a captioned image from that height; without it
 * the caption is given its whole share of the slide and the image is drawn
 * smaller than Lightbox 5 drew it.
 *
 * @param {Object} handlers `on` map.
 * @return {Object} A new map.
 */
function fitCaptionHeights(handlers) {
	const captionHeight = createModulaLightboxCaptionHeight();
	const listeners = {
		'Carousel.attachSlideEl': (_fancybox, _carousel, slide) =>
			captionHeight.attach(slide),
		'Carousel.detachSlideEl': (_fancybox, _carousel, slide) =>
			captionHeight.detach(slide),
		'Carousel.contentReady': (_fancybox, _carousel, slide) =>
			captionHeight.refresh(slide),
		destroy: () => captionHeight.disconnect(),
	};
	return Object.keys(listeners).reduce(
		(fitted, eventName) =>
			listenAfter(fitted, eventName, listeners[eventName]),
		handlers
	);
}

/**
 * The lightbox a carousel is in. Lightbox 5 drew the slideshow's progress
 * bar across the top of the lightbox; generation 6 draws it in the
 * slideshow button unless it is given a parent.
 *
 * @param {Object} carousel Carousel instance.
 * @return {Element|null} Nothing while the carousel is not in a lightbox.
 */
function lightboxOfCarousel(carousel) {
	return (
		carousel?.getContainer?.()?.closest?.('.modula-lightbox__container') ??
		null
	);
}

/**
 * @param {EventTarget|null} target Element the pointer entered or left.
 * @return {Element|null} The slide's image or video it belongs to.
 */
function slideContentOf(target) {
	return target?.closest?.(SLIDE_CONTENT_SELECTOR) ?? null;
}

/**
 * Pause on hover as 3.0.22 had it: the slideshow stops while the pointer is
 * over the slide's image or video and starts again when it leaves, and the
 * slideshow button shows it. Generation 6's own option pauses over the whole
 * carousel and leaves the button as it is, so it is switched off for the
 * classic lightbox. The listeners go away with the lightbox's container.
 *
 * @param {Object} fancybox Lightbox instance whose carousel is ready.
 */
function pauseSlideshowOverContent(fancybox) {
	const carousel = fancybox.getCarousel?.();
	const lightbox = lightboxOfCarousel(carousel);
	const autoplay = carousel?.getPlugins?.().Autoplay;
	if (!lightbox || !autoplay) {
		return;
	}

	let isPausedByHover = false;
	lightbox.addEventListener('mouseover', (event) => {
		if (!slideContentOf(event.target) || !autoplay.isEnabled()) {
			return;
		}
		isPausedByHover = true;
		autoplay.stop();
	});
	lightbox.addEventListener('mouseout', (event) => {
		const content = slideContentOf(event.target);
		const hasLeftContent =
			content !== null && !content.contains(event.relatedTarget);
		if (!hasLeftContent || !isPausedByHover || autoplay.isEnabled()) {
			return;
		}
		isPausedByHover = false;
		autoplay.start();
	});
}

/**
 * @param {Object}  handlers             `on` map from the classic page.
 * @param {boolean} pausesOnContentHover Whether the slideshow pauses on hover.
 * @return {Object} The map with the Lightbox 5 events and slide fields that
 *                  classic extensions read.
 */
function classicEventHandlers(handlers, pausesOnContentHover) {
	const withSlideImage = listenAfter(
		fitCaptionHeights(handlers),
		'Carousel.createSlide',
		exposeSlideImage
	);
	const withReveal = listenAfter(
		withSlideImage,
		'Carousel.contentReady',
		revealSlideOnShow
	);
	const bridged = bridgeSelectSlide(withReveal);
	return pausesOnContentHover
		? listenAfter(bridged, 'Carousel.ready', pauseSlideshowOverContent)
		: bridged;
}

/**
 * Give the instance the `userSlides` Lightbox 5 had, before the classic
 * page's `init` listener runs: Modula Pro reads it there and at `ready`.
 * The carousel copies each slide it is given, so from the moment it has
 * slides the list is the carousel's own: a `downloadSrc` written at `ready`
 * has to reach the slide the download button reads.
 *
 * @param {Object}        handlers `on` map.
 * @param {Array<Object>} slides   Slides the lightbox is opened with.
 * @return {Object} A new map.
 */
export function exposeUserSlides(handlers, slides) {
	const previousInit = handlers.init;
	return {
		...handlers,
		init: (fancybox, ...args) => {
			Object.defineProperty(fancybox, 'userSlides', {
				configurable: true,
				get: () => {
					const carouselSlides = fancybox
						.getCarousel?.()
						?.getSlides();
					return carouselSlides?.length ? carouselSlides : slides;
				},
			});
			if (typeof previousInit === 'function') {
				previousInit(fancybox, ...args);
			}
		},
	};
}

/**
 * Lightbox 5 read image protection from `Images.protected`. Generation 6
 * reads it from the Panzoom options of the Zoomable plugin, which lays a
 * layer over the image and stops its context menu.
 *
 * @param {Object|boolean|undefined} zoomable Generation-6 `Zoomable` option.
 * @return {Object} The option with protection on.
 */
function protectedZoomable(zoomable) {
	const current = isPlainObject(zoomable) ? zoomable : {};
	return {
		...current,
		Panzoom: { ...(current.Panzoom || {}), protected: true },
	};
}

/**
 * Lightbox 5 drew a self-hosted video from `Html.videoTpl`. Generation 6
 * reads the same placeholders from `Video.html5videoTpl`.
 *
 * @param {Object} carousel Generation-6 `Carousel` option; changed in place.
 */
function mapClassicVideoTemplate(carousel) {
	const template = carousel.Html?.videoTpl;
	if (typeof template !== 'string' || carousel.Video === false) {
		return;
	}
	if (carousel.Video?.html5videoTpl !== undefined) {
		return;
	}
	carousel.Video = { ...(carousel.Video || {}), html5videoTpl: template };
}

/**
 * Lightbox 5 read the address slug from the top-level `slug` option.
 * Generation 6's Hash plugin reads it from its own option.
 *
 * @param {Object} source Lightbox 5-shaped options.
 * @return {unknown} Generation-6 `Hash` option.
 */
function classicHashToV6(source) {
	const hasSlug = typeof source.slug === 'string' && source.slug !== '';
	return source.Hash === true && hasSlug
		? { slug: source.slug }
		: source.Hash;
}

/**
 * Modula Pro's hover zoom (`mzoom`, the options of its zoom library) adds
 * its lens and window to the page's body. Generation 6 is a modal dialog,
 * drawn above the page, so they have to be inside the lightbox to be seen.
 *
 * @param {Object} mzoom Options of the zoom library.
 * @return {Object} The options, with the lightbox as the parent unless they
 *                  name one.
 */
function hoverZoomInsideLightbox(mzoom) {
	return mzoom.zoomContainerAppendTo === undefined
		? { ...mzoom, zoomContainerAppendTo: `.${CLASSIC_LIGHTBOX_CLASS}` }
		: mzoom;
}

/**
 * @param {Object} opts  Lightbox 5-shaped options.
 * @param {number} index Slide to open.
 * @return {Object} Generation-6 options.
 */
export function classicOptsToV6(opts, index) {
	const source = { ...(opts || {}) };
	const carousel = { ...(source.Carousel || {}) };

	CAROUSEL_PLUGIN_KEYS.forEach((key) => {
		if (
			Object.prototype.hasOwnProperty.call(source, key) &&
			carousel[key] === undefined
		) {
			carousel[key] = source[key];
			delete source[key];
		}
	});

	if (carousel.Toolbar) {
		carousel.Toolbar = classicToolbarToV6(carousel.Toolbar);
	}
	if (carousel.formatCaption === undefined) {
		carousel.formatCaption = classicCaptionElement;
	}
	mapClassicVideoTemplate(carousel);

	if (source.Images?.Panzoom && !carousel.Zoomable) {
		carousel.Zoomable = {
			maxScale: source.Images.Panzoom.maxScale ?? 2,
		};
	}
	if (source.Images?.protected === true && carousel.Zoomable !== false) {
		carousel.Zoomable = protectedZoomable(carousel.Zoomable);
	}
	if (source.Hash !== undefined) {
		source.Hash = classicHashToV6(source);
	}
	if (isPlainObject(source.mzoom)) {
		source.mzoom = hoverZoomInsideLightbox(source.mzoom);
	}

	const pausesOnContentHover = Boolean(source.Slideshow?.pauseOnHover);
	if (source.Slideshow) {
		carousel.Autoplay = {
			...(carousel.Autoplay || {}),
			autoStart: Boolean(source.Slideshow.playOnStart),
			timeout: source.Slideshow.timeout,
			// See pauseSlideshowOverContent().
			pauseOnHover: false,
			progressbarParentEl:
				carousel.Autoplay?.progressbarParentEl ?? lightboxOfCarousel,
		};
		delete source.Slideshow;
	}

	const thumbsPosition = carousel.Thumbs?.position || 'bottom';
	return finalizeLightboxV1Runtime(
		{
			...source,
			mainClass: classicMainClass(source.mainClass),
			on: classicEventHandlers(source.on || {}, pausesOnContentHover),
			startIndex: source.startIndex ?? index ?? 0,
			Carousel: carousel,
			modulaThumbsPosition: thumbsPosition,
		},
		{
			isMobile:
				typeof navigator !== 'undefined' &&
				/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
					navigator.userAgent || ''
				),
		}
	);
}

/**
 * @param {Array<Object>} links
 * @param {Object}        opts
 * @param {number}        index
 * @return {Object} Lightbox instance.
 */
export function openClassicLightbox(links, opts, index) {
	const slides = classicSlides(links);
	const options = classicOptsToV6(opts, index);
	options.on = exposeUserSlides(options.on, slides);

	// Once, for a lightbox that keeps its slide in the address: the plugin
	// then follows the address too (Back closes the lightbox).
	if (isPlainObject(options.Hash)) {
		Hash.setup(Lightbox);
	}
	return Lightbox.show(slides, options);
}
