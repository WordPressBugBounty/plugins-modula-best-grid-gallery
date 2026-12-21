/**
 * Lightbox plugin: keeps the open slide in the URL hash and opens from it.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { canUseDOM } from '../../utils/canUseDOM.js';
import { isPlainObject } from '../../utils/isPlainObject.js';
import { ATTR } from '../../compat/legacyDom.js';

let lightboxApi;
let startFromUrlTimer;
let isStartingFromUrl = !1;
let hasPushedHistoryEntry = !1;
let isUpdatingHash = !1;
let isClosingFromHash = !1;

const getInfoFromURL = () => {
	const urlHash = new URL(document.URL).hash,
		hashParts = urlHash.slice(1).split('-'),
		lastPart = hashParts[hashParts.length - 1],
		urlIndex =
			(lastPart &&
				/^\+?\d+$/.test(lastPart) &&
				parseInt(hashParts.pop() || '1', 10)) ||
			1;
	return { urlHash, urlSlug: hashParts.join('-'), urlIndex };
};
const hasActiveInstance = () => {
	const lightboxInstance = lightboxApi?.getInstance(),
		state = lightboxInstance?.getState();
	return !(!lightboxInstance || (0 !== state && 1 !== state));
};
const startFromUrl = () => {
	if (!lightboxApi) {
		return;
	}
	if (hasActiveInstance()) {
		return;
	}
	const { urlSlug, urlIndex } = getInfoFromURL();
	if (!urlSlug) {
		return;
	}
	let triggerElement = document.querySelector(`[data-slug="${urlSlug}"]`);
	if (triggerElement) {
		lightboxApi.fromTriggerEl(triggerElement);
	}
	if (!hasActiveInstance()) {
		triggerElement = document.querySelectorAll(
			`[${ATTR.group}="${urlSlug}"]`
		)[urlIndex - 1];
		if (triggerElement) {
			lightboxApi.fromTriggerEl(triggerElement, {
				startIndex: urlIndex - 1,
			});
		}
	}
	if (
		hasActiveInstance() &&
		triggerElement &&
		!triggerElement.closest('[inert]')
	) {
		triggerElement.scrollIntoView({
			behavior: 'instant',
			block: 'center',
			inline: 'center',
		});
	}
};
const getGallerySlug = (lightboxInstance) => {
	const hashOptions = lightboxInstance.getOptions().Hash,
		slide = lightboxInstance.getSlide();
	return (
		(slide &&
			(slide.slug ||
				slide.fancybox ||
				(isPlainObject(hashOptions) ? hashOptions.slug : ''))) ||
		''
	);
};
const buildSlideHash = (lightboxInstance) => {
	const gallerySlug = getGallerySlug(lightboxInstance),
		slide = lightboxInstance.getSlide();
	if (!slide || !gallerySlug) {
		return '';
	}
	const slideNumber = parseInt(slide.index + '', 10) + 1;
	let hash = slide.slug ? `#${slide.slug}` : `#${gallerySlug}-${slideNumber}`;
	if ((lightboxInstance.getCarousel()?.getPages()?.length || 0) < 2) {
		hash = `#${gallerySlug}`;
	}
	return hash;
};
const onHashChange = () => {
	if (!lightboxApi) {
		return;
	}
	if (isUpdatingHash) {
		return;
	}
	const lightboxInstance = lightboxApi?.getInstance(),
		carousel = lightboxInstance?.getCarousel(),
		{ urlSlug, urlIndex } = getInfoFromURL(),
		hashOptions = lightboxInstance?.getOptions().Hash;
	if (hashOptions === !1) {
		return;
	}
	if (lightboxInstance && 1 === lightboxInstance.getState() && carousel) {
		const slides = carousel.getSlides();
		for (const slide of slides || []) {
			if (
				slide.slug === urlSlug ||
				((slide.fancybox === urlSlug ||
					(isPlainObject(hashOptions) &&
						hashOptions.slug === urlSlug)) &&
					slide.index === urlIndex - 1)
			) {
				hasPushedHistoryEntry = !1;
				carousel.goTo(slide.index);
				return;
			}
		}
		isClosingFromHash = !0;
		lightboxInstance.close();
		isClosingFromHash = !1;
	}
	startFromUrl();
};
const onDocumentReady = () => {
	if (!lightboxApi) {
		return;
	}
	startFromUrlTimer = setTimeout(() => {
		isStartingFromUrl = !0;
		startFromUrl();
		isStartingFromUrl = !1;
	}, 300);
	window.addEventListener('hashchange', onHashChange, !1);
};

let savedScrollRestoration;

function restoreScrollRestoration() {
	if (!history.scrollRestoration || !savedScrollRestoration) {
		return;
	}
	history.scrollRestoration = savedScrollRestoration;
	savedScrollRestoration = void 0;
}

function isInSandboxedIframe() {
	if (window.parent === window) {
		return !1;
	}
	let frameElement;
	try {
		frameElement = window.frameElement;
	} catch (_error) {
		frameElement = null;
	}
	return null === frameElement
		? 'data:' === location.protocol
		: frameElement.hasAttribute('sandbox');
}

const Hash = () => {
	let activeLightbox,
		hashBeforeOpen = '';
	function onReady() {
		if (
			!activeLightbox ||
			!activeLightbox.isTopMost() ||
			activeLightbox.getOptions().Hash === !1
		) {
			return;
		}
		if (isStartingFromUrl) {
			const syncedCarousel = activeLightbox.getOptions().sync;
			if (syncedCarousel) {
				syncedCarousel.goTo(
					activeLightbox?.getCarousel()?.getPageIndex() || 0,
					{ transition: !1, tween: !1 }
				);
			}
		}
		const carousel = activeLightbox.getCarousel();
		if (!carousel) {
			return;
		}
		if (!activeLightbox.getSlide()) {
			return;
		}
		const gallerySlug = getGallerySlug(activeLightbox);
		if (!gallerySlug) {
			return;
		}
		const { urlHash, urlSlug } = getInfoFromURL(),
			slideHash = buildSlideHash(activeLightbox);
		if (urlHash !== slideHash) {
			hashBeforeOpen = urlHash;
		}
		if (history.scrollRestoration && !savedScrollRestoration) {
			savedScrollRestoration = history.scrollRestoration;
			history.scrollRestoration = 'manual';
			window.addEventListener('beforeunload', restoreScrollRestoration);
		}
		carousel.on('change', onSlideChange);
		const shouldPushState = gallerySlug !== urlSlug;
		try {
			window.history[shouldPushState ? 'pushState' : 'replaceState'](
				{},
				document.title,
				window.location.pathname + window.location.search + slideHash
			);
			if (shouldPushState) {
				hasPushedHistoryEntry = !0;
			}
		} catch (_error) {
			// Cross-origin frame; cannot modify history.
		}
	}
	function onSlideChange() {
		if (
			!activeLightbox ||
			!activeLightbox.isTopMost() ||
			activeLightbox.getOptions().Hash === !1
		) {
			return;
		}
		if (!activeLightbox.getSlide()) {
			return;
		}
		if (!getGallerySlug(activeLightbox)) {
			return;
		}
		const slideHash = buildSlideHash(activeLightbox);
		isUpdatingHash = !0;
		try {
			window.history.replaceState(
				{},
				document.title,
				window.location.pathname + window.location.search + slideHash
			);
		} catch (_error) {
			// Cross-origin frame; cannot replace history state.
		}
		isUpdatingHash = !1;
	}
	function onClose() {
		if (
			!activeLightbox ||
			!activeLightbox.isTopMost() ||
			activeLightbox.getOptions().Hash === !1 ||
			isClosingFromHash
		) {
			return;
		}
		if (!getGallerySlug(activeLightbox)) {
			return;
		}
		isUpdatingHash = !0;
		try {
			if (
				hasPushedHistoryEntry &&
				!isInSandboxedIframe() &&
				// eslint-disable-next-line @wordpress/no-global-active-element -- no ownerDocument ref available
				'IFRAME' !== document.activeElement?.nodeName
			) {
				window.history.back();
			} else {
				window.history.replaceState(
					{},
					document.title,
					window.location.pathname +
						window.location.search +
						hashBeforeOpen
				);
			}
		} catch (_error) {
			// Cross-origin frame; cannot modify history.
		}
		isUpdatingHash = !1;
	}
	return {
		init(lightboxInstance) {
			clearTimeout(startFromUrlTimer);
			activeLightbox = lightboxInstance;
			activeLightbox.on('ready', onReady);
			activeLightbox.on('close', onClose);
		},
		destroy() {
			activeLightbox?.off('ready', onReady);
			activeLightbox?.off('close', onClose);
			const carousel = activeLightbox?.getCarousel();
			if (carousel) {
				carousel.off('change', onSlideChange);
			}
			activeLightbox = void 0;
			if (!lightboxApi?.getInstance()) {
				restoreScrollRestoration();
				window.removeEventListener(
					'beforeunload',
					restoreScrollRestoration
				);
			}
		},
	};
};

Hash.getInfoFromURL = getInfoFromURL;
Hash.startFromUrl = startFromUrl;
Hash.setup = function (lightboxClass) {
	if (lightboxApi) {
		return;
	}
	lightboxApi = lightboxClass;
	if (canUseDOM()) {
		if (/complete|interactive|loaded/.test(document.readyState)) {
			onDocumentReady();
		} else {
			document.addEventListener('DOMContentLoaded', onDocumentReady);
		}
	}
};

export { Hash };
