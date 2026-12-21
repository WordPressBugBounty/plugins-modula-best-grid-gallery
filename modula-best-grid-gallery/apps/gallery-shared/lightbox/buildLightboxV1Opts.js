/**
 * Build @modula-lightbox v6 Lightbox options from Modula gallery settings.
 *
 * @package
 */
import {
	lightboxChromeTexts,
	lightboxChromeToolbarOmitKeys,
	selectLightboxChrome,
} from '../../modula-lightbox/v1/lightbox/chrome';
import { isModulaLightboxSidebarThumbsPosition } from '../utils/lightboxSidebarThumbs';
import {
	applyCompactCarouselToolbar,
	resolveModulaLightboxCompactToolbar,
} from './modulaLightboxCompactToolbar';
import {
	classes,
	LIGHTBOX_COMMENTS_BUTTON_CLASSES,
	LIGHTBOX_INSTANCE_CLASSES,
	ownClass,
} from './lightboxDomNames.js';

const SHARE_BUTTON_TPL = `<button data-fancybox-share data-modula-lightbox-share class="${classes('button')}" title="Share"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2.55 19c1.4-8.4 9.1-9.8 11.9-9.8V5l7 7-7 6.3v-3.5c-2.8 0-10.5 2.1-11.9 4.2z"/></svg></button>`;

const COMMENTS_TOGGLE_BUTTON_TPL = `<button class="${LIGHTBOX_COMMENTS_BUTTON_CLASSES} ${classes('button')}" id="modula-comments-toggle" title="Comments"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H3l2.5-4A8.5 8.5 0 1 1 21 11.5Z"/></svg></button>`;

/**
 * Whether Loop slides is on (`loop_lightbox` flat key).
 *
 * @param {Object} flat
 * @return {boolean}
 */
function isLoopLightboxEnabled(flat) {
	const raw = flat?.loop_lightbox;
	return raw === 1 || raw === true || raw === '1';
}

const V6_MAIN_TPL =
	`<dialog class="${classes('dialog')}">\n` +
	`  <div class="${classes('container')}" tabindex="0" aria-label="{{MODAL}}">\n` +
	`    <div class="${classes('backdrop')}"></div>\n` +
	`    <div class="${classes('lightboxCarousel')}"></div>\n` +
	'  </div>\n' +
	'</dialog>';

const V6_SIDEBAR_MAIN_TPL = (position) =>
	`<dialog class="${classes('dialog')}">\n` +
	`  <div class="${classes('container')} has-sidebar has-thumbs-sidebar" tabindex="0" aria-label="{{MODAL}}">\n` +
	`    <div class="${classes('backdrop')}"></div>\n` +
	`    <div class="${classes('lightboxCarousel')}"></div>\n` +
	`    <div class="${classes('lightboxSidebar')} ${position}" data-modula-thumbs-sidebar="${position}"></div>\n` +
	'  </div>\n' +
	'</dialog>';

/**
 * Lightbox v6 main template when Pro Comments sidebar is active.
 *
 * @param {boolean}     sidebarHidden           Start with comments panel collapsed.
 * @param {string|null} [thumbsSidebarPosition] Left/right thumbs strip outside comments grid.
 * @return {string}
 */
const V6_COMMENTS_MAIN_TPL = (sidebarHidden, thumbsSidebarPosition = null) => {
	const thumbsSidebar =
		thumbsSidebarPosition && thumbsSidebarPosition !== 'bottom'
			? `    <div class="${classes('lightboxSidebar')} ${thumbsSidebarPosition}" data-modula-thumbs-sidebar="${thumbsSidebarPosition}"></div>\n`
			: '';
	const thumbsSidebarClass =
		thumbsSidebarPosition && thumbsSidebarPosition !== 'bottom'
			? ' has-thumbs-sidebar'
			: '';

	return (
		`<dialog class="${classes('dialog')}">\n` +
		`  <div class="${classes('container')} has-sidebar has-modula-comments${thumbsSidebarClass}${
			sidebarHidden ? ' sidebar-hidden' : ''
		}" tabindex="0" aria-label="{{MODAL}}">\n` +
		`    <div class="${classes('backdrop')}"></div>\n` +
		thumbsSidebar +
		`    <div class="${classes('lightboxCarousel')}">\n` +
		`      <div class="${classes('lightboxGrid')}">\n` +
		`        <div class="${classes('lightboxColumn')} with-viewport">\n` +
		`          <div class="${classes('lightboxViewport')}"></div>\n` +
		'        </div>\n' +
		`        <div class="${classes('lightboxColumn')} with-sidebar">\n` +
		`          <div id="modula-comments-wrapper" class="${classes('lightboxSidebar')} modula-comments-sidebar"></div>\n` +
		'        </div>\n' +
		'      </div>\n' +
		'    </div>\n' +
		'  </div>\n' +
		'</dialog>'
	);
};

const DEFAULT_L10N = {
	CLOSE: 'Close',
	NEXT: 'Next',
	PREV: 'Previous',
	MORE: 'More actions',
	DOWNLOAD: 'Download',
	TOGGLE_THUMBS: 'Thumbnails',
	TOGGLE_FULLSCREEN: 'Fullscreen',
	TOGGLE_FULL: 'Zoom',
};

/**
 * Map Modula transitionEffect values to Lightbox v6 Carousel.transition.
 *
 * @param {string|undefined} effect
 * @return {string|undefined}
 */
function mapModulaCarouselTransition(effect) {
	if (!effect || effect === 'false') {
		return 'fade';
	}
	if (effect === 'classic') {
		// v6 has no "classic" transition type; legacy Modula used horizontal slide.
		return 'slide';
	}
	return effect;
}

/**
 * @param {boolean} enabled
 * @return {Object}
 */
function buildKeyboardMap(enabled) {
	if (enabled) {
		return {
			Escape: 'close',
			Delete: 'close',
			Backspace: 'close',
			PageUp: 'next',
			PageDown: 'prev',
			ArrowUp: 'prev',
			ArrowDown: 'next',
			ArrowRight: 'next',
			ArrowLeft: 'prev',
		};
	}
	return {
		Escape: 'close',
		Delete: 'close',
		Backspace: 'close',
		PageUp: false,
		PageDown: false,
		ArrowUp: false,
		ArrowDown: false,
		ArrowRight: false,
		ArrowLeft: false,
	};
}

/**
 * Close is always the last toolbar icon on the right.
 *
 * @param {string[]} right
 * @return {string[]}
 */
function pinCloseLast(right) {
	const withoutClose = right.filter((key) => key !== 'close');
	if (right.includes('close')) {
		withoutClose.push('close');
	}
	return withoutClose;
}

/**
 * @param {Object} flat
 * @return {Object}
 */
function buildCarouselToolbarFromFlat(flat) {
	const toolbarEnabled = flat.lightbox_toolbar === 1;
	const left = [];
	const right = [];

	if (toolbarEnabled && flat.lightbox_infobar === 1) {
		left.push('counter');
	}

	/** @type {Record<string, unknown>|undefined} */
	let shareItem;
	/** @type {Record<string, unknown>|undefined} */
	let toggleCommentsItem;

	// The Zoom button, the magnifier's toggle, the download button and Download
	// all are Pro's modules (ADR 0062).
	if (toolbarEnabled) {
		if (flat.lightbox_share === 1) {
			shareItem = { tpl: SHARE_BUTTON_TPL };
			right.push('share');
		}
		if (flat.lightbox_thumbs === 1) {
			right.push('thumbs');
		}
		if (flat.enable_fullscreen === 1) {
			right.push('fullscreen');
		}
		// Pro supplies the comments panel with its payload; without it the button would do nothing.
		const hasCommentsPanel =
			Boolean(flat.galleryComments) &&
			typeof flat.galleryComments === 'object';
		if (
			hasCommentsPanel &&
			flat.comment_status === 1 &&
			flat.toggle_comments === 1
		) {
			toggleCommentsItem = { tpl: COMMENTS_TOGGLE_BUTTON_TPL };
			right.unshift('toggleComments');
		}
		if (flat.lightbox_close === 1) {
			right.push('close');
		}
	}

	const rightPinned = pinCloseLast(right);
	const hasToolbarItems = left.length > 0 || rightPinned.length > 0;

	return {
		enabled: hasToolbarItems,
		display: {
			left,
			middle: [],
			right: rightPinned,
		},
		...(shareItem || toggleCommentsItem
			? {
					items: {
						...(shareItem ? { share: shareItem } : {}),
						...(toggleCommentsItem
							? { toggleComments: toggleCommentsItem }
							: {}),
					},
				}
			: {}),
	};
}

/**
 * @param {Object} flat
 * @return {boolean}
 */
function isModulaLightboxThumbsEnabled(flat) {
	return flat.lightbox_thumbs === 1 || flat.lightbox_thumbsAutoStart === 1;
}

/**
 * Chrome id and gallery name a caller passed for this open.
 *
 * @param {Object} args Open arguments. `lightboxChrome` is not a gallery setting.
 * @return {Object} Fields to copy onto the lightbox options. Empty when neither was passed.
 */
export function callerLightboxChrome(args) {
	const chrome =
		typeof args.lightboxChrome === 'string'
			? args.lightboxChrome.trim()
			: '';
	const fields = {};
	if (chrome !== '') {
		fields.modulaLightboxChrome = chrome;
	}
	if (typeof args.galleryName === 'string') {
		fields.modulaGalleryName = args.galleryName;
	}
	return fields;
}

/**
 * @param {Object}  flat                  Legacy-shaped flat keys from grouped settings.
 * @param {Object}  [opts]
 * @param {boolean} [opts.editorPreview]
 * @param {string}  [opts.lightboxChrome] Chrome id for this open. Not a gallery setting.
 * @param {string}  [opts.galleryName]    Gallery name for the framed top bar.
 * @param {Object}  [opts.l10n]           Lightbox texts the server translated. Only the chrome's texts are taken.
 * @return {Object} Lightbox v6 options (shell chosen in finalizeLightboxV1Runtime).
 */
export function buildLightboxV1OptsFromFlat(flat, opts = {}) {
	const editorPreview = Boolean(opts.editorPreview);
	const thumbsPosition = flat.lightbox_thumbsPosition || 'bottom';
	const thumbsEnabled = isModulaLightboxThumbsEnabled(flat);
	const animationEffect = flat.lightbox_animationEffect;
	const hasCustomAnimation = animationEffect && animationEffect !== 'false';

	const wheelNavEnabled = true;
	const loopLightboxEnabled = isLoopLightboxEnabled(flat);

	/** @type {Record<string, unknown>} */
	const carousel = {
		Panzoom: {
			touch: true,
		},
		// Match Pro fancybox `loop`: only explicit Loop slides — do not force-wrap for slideshow.
		infinite: loopLightboxEnabled,
		Toolbar: buildCarouselToolbarFromFlat(flat),
		Thumbs: thumbsEnabled
			? {
					showOnStart: flat.lightbox_thumbsAutoStart === 1,
					minCount: 2,
					position: thumbsPosition,
					type: 'modern',
					Carousel: {
						classes: {
							container: ownClass('lightboxThumbs'),
						},
						infinite: false,
					},
				}
			: false,
		Zoomable: {
			maxScale: 2,
			/*
			 * Lightbox v6 splits wheel handling:
			 * - top-level `wheel: 'slide'|'close'|false` → lightbox prev/next/close
			 * - Panzoom `wheelAction: Zoom` (default) → image zoom
			 * Legacy Modula mapped lightbox_wheel → Lightbox `wheel: 'slide'` (navigation),
			 * never image zoom. Wheel navigation is always on; keep Panzoom wheel zoom off
			 * so scroll only navigates (legacy parity).
			 */
			Panzoom: {
				wheelAction: false,
				/*
				 * When “close on click” is on, do not steal the click for ToggleFull zoom —
				 * openModulaLightbox closes on Carousel.click instead.
				 */
				...(flat.lightbox_clickSlide === 1
					? { clickAction: false }
					: {}),
			},
		},
	};

	carousel.transition = mapModulaCarouselTransition(
		flat.lightbox_transitionEffect
	);
	carousel.fill = true;
	carousel.center = true;
	carousel.slidesPerPage = 1;

	if (flat.open_fullscreen === 1 && !editorPreview) {
		carousel.Fullscreen = { autoStart: true };
	}

	if (flat.show_navigation !== 1) {
		carousel.Arrows = false;
	}

	/** @type {string[]} */
	const modulaShare = [];
	if (flat.lightbox_share === 1) {
		if (flat.lightbox_facebook === 1) {
			modulaShare.push('facebook');
		}
		if (flat.lightbox_twitter === 1) {
			modulaShare.push('twitter');
		}
		if (flat.lightbox_whatsapp === 1) {
			modulaShare.push('whatsapp');
		}
		if (flat.lightbox_linkedin === 1) {
			modulaShare.push('linkedin');
		}
		if (flat.lightbox_pinterest === 1) {
			modulaShare.push('pinterest');
		}
		if (flat.lightbox_email === 1) {
			modulaShare.push('email');
		}
	}

	/**
	 * Lightbox slide keyframes compute `calc(-100% - var(--modula-lightbox-carousel-gap, 0))`;
	 * the gap must be a length (`0px`), since a unitless `0` invalidates that calc
	 * and slides overlap instead of animating.
	 *
	 * @type {Record<string, string>}
	 */
	const mainStyle = {
		'--modula-lightbox-carousel-slide-width': '100%',
		'--modula-lightbox-carousel-slide-height': '100%',
		'--modula-lightbox-carousel-slide-padding': 'clamp(12px, 2.5vh, 28px)',
		'--modula-lightbox-carousel-gap': '0px',
		'--f-carousel-slide-width': '100%',
		'--f-carousel-slide-height': '100%',
		'--f-carousel-slide-padding': 'clamp(12px, 2.5vh, 28px)',
		'--f-carousel-gap': '0px',
	};

	const backdropColor =
		typeof flat.lightbox_background_color === 'string'
			? flat.lightbox_background_color.trim()
			: '';
	if (backdropColor !== '') {
		mainStyle['--modula-lightbox-backdrop-bg'] = backdropColor;
		mainStyle['--modula-lightbox-bg'] = backdropColor;
		mainStyle['--modula-lightbox-opacity'] = '1';
		mainStyle['--fancybox-backdrop-bg'] = backdropColor;
		mainStyle['--fancybox-bg'] = backdropColor;
		mainStyle['--fancybox-opacity'] = '1';
	}

	/** @type {Record<string, unknown>} */
	const v6 = {
		mainClass: flat.gallery_id
			? `${LIGHTBOX_INSTANCE_CLASSES} modula-lightbox-${flat.gallery_id}`
			: LIGHTBOX_INSTANCE_CLASSES,
		mainStyle,
		mainTpl: V6_MAIN_TPL,
		modulaThumbsPosition: thumbsPosition,
		// Never use Lightbox "auto" slide close — Modula renders close only in Carousel.Toolbar.
		closeButton: false,
		/*
		 * Legacy: clickSlide + backdropClick both map to close (BC keeps backdropClick).
		 * Lightbox v6 only has backdropClick for empty slide / backdrop; image clicks are
		 * handled via modulaCloseOnContentClick in openModulaLightbox.
		 */
		backdropClick: flat.lightbox_clickSlide === 1 ? 'close' : false,
		modulaCloseOnContentClick: flat.lightbox_clickSlide === 1,
		// The server's translations reach only the chrome's texts here.
		l10n: { ...DEFAULT_L10N, ...lightboxChromeTexts(opts.l10n) },
		modulaShare,
		lightboxEmailSubject:
			typeof flat.email_subject === 'string' ? flat.email_subject : '',
		lightboxEmailMessage:
			typeof flat.email_message === 'string' ? flat.email_message : '',
		Carousel: carousel,
		zoomEffect: !hasCustomAnimation,
		fadeEffect: true,
		showClass: hasCustomAnimation
			? `m-${animationEffect}In`
			: ownClass('zoomInUp'),
		hideClass: hasCustomAnimation
			? `m-${animationEffect}Out`
			: ownClass('fadeOut'),
		placeFocusBack: true,
		hideScrollbar: true,
		modal: true,
		keyboard: buildKeyboardMap(true),
		// Legacy BC: truthy lightbox_wheel → Lightbox `wheel: 'slide'` (prev/next navigation).
		wheel: wheelNavEnabled ? 'slide' : false,
	};

	if (backdropColor !== '') {
		// Consumed by prepareModulaLightboxV1 → applyLightboxPreviewBackgroundColor.
		v6.previewBackgroundColor = backdropColor;
	}

	/*
	 * Mixed-gallery video lightbox autoplay (Lightbox v6).
	 * Plugin reads slide.autoplay ?? Carousel.Video.autoplay; Lightbox default is true.
	 * Classic PHP / legacy Lightbox still use Html.videoAutoplay — do not set that here.
	 * playVideo() tries unmuted first and only mutes if the browser rejects playback.
	 */
	carousel.Video = {
		...(carousel.Video && typeof carousel.Video === 'object'
			? carousel.Video
			: {}),
		autoplay: flat['autoplay-videos'] === 1,
	};

	if (flat.comment_status === 1) {
		v6.modulaCommentsEnabled = true;
		v6.modulaCommentsCollapsed =
			flat.toggle_comments === 1 && flat.start_collapsed === 1;
	}

	if (flat.galleryComments && typeof flat.galleryComments === 'object') {
		v6.galleryComments = flat.galleryComments;
	}

	Object.assign(v6, callerLightboxChrome(opts));
	if (flat.showTitleLightbox === 1) {
		v6.modulaLightboxShowTitle = true;
	}

	return v6;
}

/**
 * @param {Object} carousel
 * @param {string} thumbsPosition
 */
function applySidebarThumbsCarouselConfig(carousel, thumbsPosition) {
	carousel.Thumbs = {
		...(typeof carousel.Thumbs === 'object' ? carousel.Thumbs : {}),
		position: thumbsPosition,
		type: 'classic',
		parentEl: buildSidebarThumbsParentEl(thumbsPosition),
		Carousel: {
			...(typeof carousel.Thumbs === 'object' && carousel.Thumbs?.Carousel
				? carousel.Thumbs.Carousel
				: {}),
			vertical: true,
			infinite: false,
		},
	};
}

/**
 * @param {Object} carousel
 * @param {string} thumbsPosition
 */
function applyBottomModernThumbsCarouselConfig(carousel, thumbsPosition) {
	// Narrow / mobile paths fall through here while the saved setting may still
	// be left/right — never keep a sidebar position on the modern bottom strip.
	const position = isModulaLightboxSidebarThumbsPosition({
		Thumbs: { position: thumbsPosition },
	})
		? 'bottom'
		: thumbsPosition || 'bottom';
	carousel.Thumbs = {
		...(typeof carousel.Thumbs === 'object' ? carousel.Thumbs : {}),
		position,
		type: 'modern',
	};
	delete carousel.Thumbs.parentEl;
	if (carousel.Thumbs.Carousel) {
		const thumbsCarousel = { ...carousel.Thumbs.Carousel };
		delete thumbsCarousel.vertical;
		carousel.Thumbs.Carousel = {
			...thumbsCarousel,
			infinite: false,
		};
	} else {
		carousel.Thumbs.Carousel = { infinite: false };
	}
}

/**
 * @param {string} position
 * @return {(carouselInstance: object) => HTMLElement|null}
 */
function buildSidebarThumbsParentEl(position) {
	return (carouselInstance) => {
		const carouselEl = carouselInstance?.getContainer?.();
		const container =
			carouselEl?.closest?.(`.${ownClass('container')}`) ||
			carouselInstance
				?.getViewport?.()
				?.closest?.(`.${ownClass('container')}`);
		if (!container) {
			return carouselEl || null;
		}
		const selector = `[data-modula-thumbs-sidebar="${position}"]`;
		let sidebar = container.querySelector(selector);
		if (!sidebar) {
			sidebar = document.createElement('div');
			sidebar.className = `${classes('lightboxSidebar')} ${position}`;
			sidebar.setAttribute('data-modula-thumbs-sidebar', position);
			container.appendChild(sidebar);
		}
		return sidebar;
	};
}

/**
 * One toolbar column without the keys that leave it.
 *
 * @param {unknown} keys Column entries, when the column is a list.
 * @param {Set}     omit Keys to drop.
 * @return {Array} The column without those keys.
 */
function columnWithoutToolbarKeys(keys, omit) {
	if (!Array.isArray(keys)) {
		return [];
	}
	return keys.filter((key) => !omit.has(key));
}

/**
 * Toggles that open a region only the default lightbox chrome has. A
 * non-default chrome's shell holds the thumbnails, when on, and has no
 * comments sidebar, so Pro's comments panel finds nowhere to render.
 */
const DEFAULT_SHELL_TOGGLE_KEYS = ['thumbs', 'toggleComments'];

/**
 * A non-default lightbox chrome has no thumbnails or comments toggle.
 *
 * @param {Object|false|undefined} toolbar Toolbar options.
 * @return {Object|false|undefined} The toolbar without those toggles.
 */
function toolbarWithoutDefaultShellToggles(toolbar) {
	if (!toolbar || typeof toolbar !== 'object') {
		return toolbar;
	}
	const display = toolbar.display || {};
	const omit = new Set(DEFAULT_SHELL_TOGGLE_KEYS);
	return {
		...toolbar,
		display: {
			...display,
			left: columnWithoutToolbarKeys(display.left, omit),
			middle: columnWithoutToolbarKeys(display.middle, omit),
			right: columnWithoutToolbarKeys(display.right, omit),
		},
	};
}

/**
 * Toolbar with some keys removed. When that leaves an enabled toolbar with
 * nothing to show, the toolbar is off: the chrome placed those keys itself.
 *
 * @param {Object|false|undefined} toolbar  Toolbar options.
 * @param {string[]}               keyNames Keys to drop.
 * @return {Object|false|undefined} The toolbar, or false when nothing remains.
 */
function toolbarWithoutKeys(toolbar, keyNames) {
	if (!toolbar || typeof toolbar !== 'object') {
		return toolbar;
	}
	const omit = new Set(keyNames);
	const display = toolbar.display || {};
	const next = {
		...toolbar,
		display: {
			...display,
			left: columnWithoutToolbarKeys(display.left, omit),
			middle: columnWithoutToolbarKeys(display.middle, omit),
			right: columnWithoutToolbarKeys(display.right, omit),
		},
	};
	if (toolbar.enabled !== false && !toolbarHasItems(next)) {
		return false;
	}
	return next;
}

/**
 * Whether a toolbar column still lists this control.
 *
 * @param {Object|false|undefined} toolbar Toolbar options.
 * @param {string}                 keyName Control key.
 * @return {boolean} True when the toolbar is on and a column lists the key.
 */
function toolbarIncludesKey(toolbar, keyName) {
	if (!toolbar || typeof toolbar !== 'object' || toolbar.enabled === false) {
		return false;
	}
	const display = toolbar.display || {};
	return ['left', 'middle', 'right'].some(
		(column) =>
			Array.isArray(display[column]) && display[column].includes(keyName)
	);
}

/**
 * The counter is hidden for a one-item open, as the toolbar already does.
 * An unknown count keeps it: the open has not said there is only one item.
 *
 * @param {Object|false|undefined} toolbar    Toolbar options.
 * @param {number|undefined}       slideCount How many items the open has.
 * @return {boolean} True when the bottom counter should be in the shell.
 */
function chromeCounterVisible(toolbar, slideCount) {
	if (!toolbarIncludesKey(toolbar, 'counter')) {
		return false;
	}
	if (typeof slideCount !== 'number' || !Number.isFinite(slideCount)) {
		return true;
	}
	return slideCount > 1;
}

/**
 * Whether the toolbar still has a control to show.
 *
 * @param {Object|false|undefined} toolbar Toolbar options.
 * @return {boolean} True when a column lists a control and the toolbar is on.
 */
function toolbarHasItems(toolbar) {
	if (!toolbar || typeof toolbar !== 'object' || toolbar.enabled === false) {
		return false;
	}
	const display = toolbar.display || {};
	return ['left', 'middle', 'right'].some(
		(column) => Array.isArray(display[column]) && display[column].length > 0
	);
}

/**
 * @param {string} [mainClass] Classes already on the open.
 * @param {string} chromeClass Classes for the selected chrome.
 * @return {string} Both, with empty pieces left out.
 */
function appendMainClass(mainClass, chromeClass) {
	return [mainClass, chromeClass].filter(Boolean).join(' ');
}

/**
 * Keep carousel event handlers the open already had, then run the chrome's.
 *
 * @param {Object|undefined}         existing Handlers already on the carousel.
 * @param {Record<string, Function>} extra    Handlers the chrome adds.
 * @return {Object} The combined handlers.
 */
function mergeCarouselEventHandlers(existing, extra) {
	const on = {
		...(existing && typeof existing === 'object' ? existing : {}),
	};
	for (const [eventName, handler] of Object.entries(extra)) {
		const previous = on[eventName];
		on[eventName] =
			typeof previous === 'function'
				? (carousel, ...args) => {
						previous(carousel, ...args);
						handler(carousel, ...args);
					}
				: handler;
	}
	return on;
}

/**
 * Styles for a selected chrome. Its colours are the shared chrome tokens in
 * the lightbox stylesheet. Caption alignment stays on the default lightbox
 * chrome. The author's background stays on the backdrop.
 *
 * @param {Object|undefined} mainStyle Styles already on the open.
 * @return {Object} Styles for this open.
 */
function mainStyleForSelectedChrome(mainStyle) {
	const style = {
		...(mainStyle && typeof mainStyle === 'object' ? mainStyle : {}),
	};
	delete style['--modula-lightbox-caption-text-align'];
	delete style['--modula-lightbox-caption-align'];
	return style;
}

/**
 * Put the toolbar in the chrome's slot. An empty toolbar stays as it was
 * handed in, including off.
 *
 * @param {Object}                 carousel       Carousel options being finalized.
 * @param {Object|false|undefined} placedToolbar  Toolbar without the thumbnails and comments toggles and the keys the chrome draws itself.
 * @param {Object}                 selectedChrome Shell the library selected.
 */
function installSelectedChromeToolbar(carousel, placedToolbar, selectedChrome) {
	if (placedToolbar === false) {
		carousel.Toolbar = false;
		return;
	}
	if (!placedToolbar || typeof placedToolbar !== 'object') {
		return;
	}
	if (!toolbarHasItems(placedToolbar)) {
		carousel.Toolbar = placedToolbar;
		return;
	}
	const toolbar = {
		...placedToolbar,
		// The chrome's slot places the tools. The toolbar plugin must not
		// position them a second time.
		absolute: false,
	};
	if (typeof selectedChrome.toolbarParentEl === 'function') {
		toolbar.parentEl = selectedChrome.toolbarParentEl;
	}
	carousel.Toolbar = toolbar;
}

/**
 * Thumbnails sit in the chrome's strip. Without a strip, they stay at the
 * bottom and the lightbox keeps its own parent.
 *
 * @param {Object} next           Options being finalized.
 * @param {Object} carousel       Carousel options being finalized.
 * @param {Object} selectedChrome Shell the library selected.
 * @param {string} thumbsPosition Thumbnail position from the open.
 */
function installSelectedChromeThumbs(
	next,
	carousel,
	selectedChrome,
	thumbsPosition
) {
	if (!carousel.Thumbs) {
		return;
	}
	applyBottomModernThumbsCarouselConfig(carousel, thumbsPosition);
	if (typeof selectedChrome.thumbsParentEl === 'function') {
		carousel.Thumbs = {
			...carousel.Thumbs,
			parentEl: selectedChrome.thumbsParentEl,
		};
	}
	next.modulaThumbsPosition = carousel.Thumbs.position;
}

/**
 * Apply the chrome's image zoom options over the open's own. An open with
 * zoomable images turned off keeps them off.
 *
 * @param {Object} carousel       Carousel options being finalized.
 * @param {Object} selectedChrome Shell the library selected.
 */
function installSelectedChromeImagePanzoom(carousel, selectedChrome) {
	const imagePanzoom = selectedChrome.imagePanzoom;
	const zoomable = carousel.Zoomable;
	const hasImagePanzoom = imagePanzoom && typeof imagePanzoom === 'object';
	const hasZoomableImages = zoomable && typeof zoomable === 'object';
	if (!hasImagePanzoom || !hasZoomableImages) {
		return;
	}
	carousel.Zoomable = {
		...zoomable,
		Panzoom: {
			...(zoomable.Panzoom && typeof zoomable.Panzoom === 'object'
				? zoomable.Panzoom
				: {}),
			...imagePanzoom,
		},
	};
}

/**
 * Install the shell a chrome selected: template, classes, colors, toolbar,
 * thumbnails, caption, and slide handlers. Device and preview adjustments
 * stay in the finalizer.
 *
 * @param {Object}                 next           Options being finalized.
 * @param {Object}                 carousel       Carousel options being finalized.
 * @param {Object}                 selectedChrome Shell the library selected.
 * @param {Object|false|undefined} placedToolbar  Toolbar without the thumbnails and comments toggles and the keys the chrome draws itself.
 * @param {string}                 thumbsPosition Thumbnail position from the open.
 */
function installSelectedLightboxChrome(
	next,
	carousel,
	selectedChrome,
	placedToolbar,
	thumbsPosition
) {
	next.mainTpl = selectedChrome.mainTpl;
	next.mainClass = appendMainClass(next.mainClass, selectedChrome.mainClass);
	next.mainStyle = mainStyleForSelectedChrome(next.mainStyle);
	installSelectedChromeToolbar(carousel, placedToolbar, selectedChrome);
	installSelectedChromeThumbs(next, carousel, selectedChrome, thumbsPosition);
	installSelectedChromeImagePanzoom(carousel, selectedChrome);
	if (typeof selectedChrome.captionEl === 'function') {
		carousel.captionEl = selectedChrome.captionEl;
	}
	if (typeof selectedChrome.onSlide === 'function') {
		carousel.on = mergeCarouselEventHandlers(carousel.on, {
			settle: selectedChrome.onSlide,
			change: selectedChrome.onSlide,
			ready: selectedChrome.onSlide,
		});
	}
}

/**
 * Apply device / preview runtime adjustments to v6 opts.
 *
 * @param {Object}                                                                                         v6Opts
 * @param {{ isMobile?: boolean, compactToolbar?: boolean, editorPreview?: boolean, slideCount?: number }} [context]
 * @return {Object}
 */
export function finalizeLightboxV1Runtime(v6Opts, context = {}) {
	const next = { ...v6Opts };
	const carousel = { ...(next.Carousel || {}) };
	const compactToolbar = resolveModulaLightboxCompactToolbar(context);
	const thumbsPosition = next.modulaThumbsPosition || 'bottom';
	const commentsEnabled =
		next.galleryComments && typeof next.galleryComments === 'object';
	const thumbsConfigured = carousel.Thumbs !== false;
	// Match compact-toolbar detection (UA + ≤768px): sidebar strips overlap
	// media/nav on narrow viewports when Left/Right stays active.
	const useSidebarThumbs =
		thumbsConfigured &&
		isModulaLightboxSidebarThumbsPosition({
			Thumbs: { position: thumbsPosition },
		}) &&
		!context.isMobile &&
		!compactToolbar;
	const chromeToolbar = toolbarWithoutDefaultShellToggles(carousel.Toolbar);
	// The tools left once the chrome has drawn its own keys, such as its counter.
	const placedToolbar = toolbarWithoutKeys(
		chromeToolbar,
		lightboxChromeToolbarOmitKeys(next.modulaLightboxChrome)
	);
	const slideCount =
		typeof context.slideCount === 'number' ? context.slideCount : undefined;
	const selectedChrome = selectLightboxChrome(next.modulaLightboxChrome, {
		galleryName:
			typeof next.modulaGalleryName === 'string'
				? next.modulaGalleryName
				: '',
		itemCount: slideCount,
		showTools: toolbarHasItems(placedToolbar),
		showThumbs:
			Boolean(carousel.Thumbs) && typeof carousel.Thumbs === 'object',
		showCounter: chromeCounterVisible(chromeToolbar, slideCount),
		showTitle: next.modulaLightboxShowTitle === true,
		compact: compactToolbar,
		l10n: next.l10n,
	});

	if (selectedChrome) {
		installSelectedLightboxChrome(
			next,
			carousel,
			selectedChrome,
			placedToolbar,
			thumbsPosition
		);
	} else if (commentsEnabled) {
		next.mainTpl = V6_COMMENTS_MAIN_TPL(
			Boolean(next.modulaCommentsCollapsed),
			useSidebarThumbs ? thumbsPosition : null
		);
		if (useSidebarThumbs) {
			applySidebarThumbsCarouselConfig(carousel, thumbsPosition);
		} else if (carousel.Thumbs) {
			applyBottomModernThumbsCarouselConfig(carousel, thumbsPosition);
		}
	} else if (useSidebarThumbs) {
		next.mainTpl = V6_SIDEBAR_MAIN_TPL(thumbsPosition);
		applySidebarThumbsCarouselConfig(carousel, thumbsPosition);
	} else if (carousel.Thumbs) {
		applyBottomModernThumbsCarouselConfig(carousel, thumbsPosition);
	}

	if (context.editorPreview) {
		next.modal = false;
		next.placeFocusBack = false;
		next.hideScrollbar = false;
		/*
		 * Strip Hash even if a caller or module set it: the URL belongs to the editor
		 * (Hash restores the prior fragment on close and fights the takeover
		 * sidebar's `#!layout` / `#!lightbox`).
		 */
		delete next.Hash;
		next.keyboard = {
			Escape: false,
			Delete: false,
			Backspace: false,
			PageUp: false,
			PageDown: false,
			ArrowUp: false,
			ArrowDown: false,
			ArrowRight: false,
			ArrowLeft: false,
		};
		carousel.Fullscreen = {
			...(carousel.Fullscreen || {}),
			autoStart: false,
		};
	}

	if (compactToolbar) {
		const toolbar = carousel.Toolbar;
		const { carousel: compactCarousel, overflowKeys } =
			applyCompactCarouselToolbar(carousel);
		Object.assign(carousel, compactCarousel);
		if (overflowKeys.length > 0) {
			next.mainClass = [next.mainClass, 'has-modula-compact-toolbar']
				.filter(Boolean)
				.join(' ');
			next.modulaCompactToolbar = {
				overflowKeys,
				items: toolbar?.items || {},
			};
		}
	}

	if (next.trapFocus === false) {
		next.modal = false;
		next.placeFocusBack = false;
	}

	if (next.autoFocus === false) {
		next.placeFocusBack = false;
	}

	/*
	 * The carousel defaults `infinite: true`. Keep an explicit boolean so a
	 * missing/lost option cannot re-enable wrap when Loop slides is off.
	 */
	carousel.infinite = carousel.infinite === true;

	next.Carousel = carousel;
	return next;
}
