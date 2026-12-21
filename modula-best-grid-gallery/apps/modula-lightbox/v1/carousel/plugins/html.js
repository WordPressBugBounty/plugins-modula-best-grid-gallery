/**
 * Carousel plugin: slides with HTML content (inline, cloned, fetched, iframe,
 * map, PDF).
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isPlainObject } from '../../utils/isPlainObject.js';
import { isString } from '../../utils/isString.js';
import { extend } from '../../utils/extend.js';
import { addClass } from '../../utils/addClass.js';
import { removeClass } from '../../utils/removeClass.js';

import { ownClass } from '../../compat/legacyDom.js';
const DEFAULT_OPTIONS = {
	autosize: !1,
	iframeAttr: { allow: 'autoplay; fullscreen', scrolling: 'auto' },
	preload: !1,
};
const Html = () => {
	let carousel;
	function getHtmlOptions() {
		const htmlOptions = carousel?.getOptions().Html;
		return isPlainObject(htmlOptions)
			? extend({}, DEFAULT_OPTIONS, htmlOptions)
			: DEFAULT_OPTIONS;
	}
	function isEnabled() {
		return !1 !== carousel?.getOptions().Html;
	}
	function isIframeSlide(slide) {
		return (
			'iframe' === slide.type ||
			'pdf' === slide.type ||
			'gmap' === slide.type
		);
	}
	function toCssSize(value) {
		const stringValue = `${value}`;
		return stringValue.match(/^\d+$/) ? `${stringValue}px` : stringValue;
	}
	function parsePixels(value) {
		if (void 0 === value || '' === value) {
			return;
		}
		const trimmedValue = `${value}`.trim();
		if (!trimmedValue.match(/^\d+(\.\d+)?(px)?$/)) {
			return;
		}
		const pixels = parseFloat(trimmedValue);
		return Number.isFinite(pixels) ? pixels : void 0;
	}
	function getSlideOption(slide, key) {
		const value = slide[key] ?? getHtmlOptions()[key];
		return 'true' === value || ('false' !== value && value);
	}
	function onAddSlide(_carousel, slide) {
		if (!isEnabled()) {
			return;
		}
		let slideType = slide.type,
			src = slide.src;
		if (!slideType && isString(src)) {
			if ('#' === src.charAt(0)) {
				slideType = 'inline';
			} else if (
				src.match(
					/(^data:image\/[a-z0-9+/=]*,)|(\.((a)?png|avif|gif|jp(g|eg)|pjp(eg)?|jfif|svg|webp|bmp|ico|tif(f)?)((\?|#).*)?$)/i
				)
			) {
				slideType = 'image';
			} else if (src.match(/\.(pdf)((\?|#).*)?$/i)) {
				slideType = 'pdf';
			} else if (src.match(/\.(html|php)((\?|#).*)?$/i)) {
				slideType = 'iframe';
			}
			if (!slideType) {
				const mapsMatch = src.match(
					/(?:maps\.)?google\.([a-z]{2,3}(?:\.[a-z]{2})?)\/(?:(?:(?:maps\/(?:place\/(?:.*)\/)?\@(.*),(\d+\.?\d+?)z))|(?:\?ll=))(.*)?/i
				);
				if (mapsMatch) {
					src = `https://maps.google.${mapsMatch[1]}/?ll=${(mapsMatch[2] ? mapsMatch[2] + '&z=' + Math.floor(parseFloat(mapsMatch[3])) + (mapsMatch[4] ? mapsMatch[4].replace(/^\//, '&') : '') : mapsMatch[4] + '').replace(/\?/, '&')}&output=${mapsMatch[4] && mapsMatch[4].indexOf('layer=c') > 0 ? 'svembed' : 'embed'}`;
					slideType = 'gmap';
				}
			}
			if (!slideType) {
				const searchMatch = src.match(
					/(?:maps\.)?google\.([a-z]{2,3}(?:\.[a-z]{2})?)\/(?:maps\/search\/)(.*)/i
				);
				if (searchMatch) {
					src = `https://maps.google.${searchMatch[1]}/maps?q=${searchMatch[2].replace('query=', 'q=').replace('api=1', '')}&output=embed`;
					slideType = 'gmap';
				}
			}
			if (slideType) {
				slide.src = src;
				slide.type = slideType;
			}
		}
	}
	function onAttachSlideEl(_carousel, slide) {
		if (!isEnabled() || !isIframeSlide(slide)) {
			return;
		}
		const slideElement = slide.el,
			src = slide.src;
		if (!carousel || !slideElement || !src) {
			return;
		}
		const iframe = document.createElement('iframe');
		addClass(iframe, ownClass('iframe'));
		for (const [attributeName, attributeValue] of Object.entries(
			getHtmlOptions().iframeAttr || {}
		)) {
			iframe.setAttribute(attributeName, attributeValue);
		}
		iframe.onerror = () => {
			slide.state = 2;
			carousel?.showError(slide, '{{IFRAME_ERROR}}');
		};
		const wrapperElement = document.createElement('div');
		addClass(wrapperElement, ownClass('html'));
		wrapperElement.append(iframe);
		slide.htmlEl = wrapperElement;
		slide.contentEl = iframe;
		addClass(slideElement, `has-html has-iframe has-${slide.type}`);
		slideElement.prepend(wrapperElement);
		updateDimensions(slide);
		const shouldPreload = getSlideOption(slide, 'preload'),
			shouldAutosize = getSlideOption(slide, 'autosize');
		if ('iframe' === slide.type && (shouldPreload || shouldAutosize)) {
			slide.state = 0;
			carousel.showLoading(slide);
			addClass(slideElement, 'is-loading');
			iframe.onload = () => {
				if (
					!carousel ||
					2 === carousel.getState() ||
					!iframe.src.length ||
					slide.contentEl !== iframe ||
					!iframe.isConnected
				) {
					return;
				}
				slide.state = 1;
				const isFirstLoad = 'true' !== iframe.dataset.ready;
				iframe.dataset.ready = 'true';
				autosizeIframe(slide);
				carousel.hideLoading(slide);
				if (isFirstLoad) {
					carousel.emit('contentReady', slide);
				}
				removeClass(slideElement, 'is-loading');
			};
			iframe.src = `${src}`;
		} else {
			iframe.src = `${src}`;
			carousel.emit('contentReady', slide);
		}
	}
	function onDetachSlideEl(_carousel, slide) {
		if (!isIframeSlide(slide)) {
			return;
		}
		const slideElement = slide.el;
		carousel?.hideError(slide);
		slide.contentEl?.remove();
		slide.contentEl = void 0;
		slide.htmlEl?.remove();
		slide.htmlEl = void 0;
		if (slideElement) {
			removeClass(slideElement, 'has-html has-iframe has-pdf has-gmap');
			removeClass(slideElement, 'is-loading');
		}
	}
	function onRefresh() {
		for (const slide of carousel?.getSlides() || []) {
			if (isIframeSlide(slide)) {
				updateDimensions(slide);
				if (1 === slide.state) {
					autosizeIframe(slide);
				}
			}
		}
	}
	function updateDimensions(slide) {
		const htmlElement = slide.htmlEl;
		if (!htmlElement || !isIframeSlide(slide)) {
			return;
		}
		htmlElement.style.aspectRatio = '';
		htmlElement.style.width = '';
		htmlElement.style.height = '';
		htmlElement.style.maxWidth = '';
		htmlElement.style.maxHeight = '';
		if (slide.width) {
			htmlElement.style.maxWidth = toCssSize(slide.width);
		}
		if (slide.height) {
			htmlElement.style.maxHeight = toCssSize(slide.height);
		}
		if (slide.aspectRatio) {
			const ratioParts = slide.aspectRatio.split('/'),
				ratioWidth = parseFloat(ratioParts[0].trim()),
				ratioHeight = ratioParts[1]
					? parseFloat(ratioParts[1].trim())
					: 0,
				ratio =
					ratioWidth && ratioHeight
						? ratioWidth / ratioHeight
						: ratioWidth;
			htmlElement.offsetHeight;
			const rect = htmlElement.getBoundingClientRect(),
				isContainerWider =
					ratio < (rect.width || 1) / (rect.height || 1);
			htmlElement.style.aspectRatio = `${slide.aspectRatio}`;
			htmlElement.style.width = isContainerWider ? 'auto' : '';
			htmlElement.style.height = isContainerWider ? '' : 'auto';
		}
	}
	function autosizeIframe(slide) {
		const iframe = slide.contentEl,
			wrapperElement = iframe?.parentElement,
			wrapperStyle = wrapperElement?.style;
		let shouldAutosize = getSlideOption(slide, 'autosize'),
			width = parsePixels(slide.width) || 0,
			height = parsePixels(slide.height) || 0;
		if (width && height) {
			shouldAutosize = !1;
		}
		if (!iframe || !wrapperElement || !wrapperStyle || !shouldAutosize) {
			return;
		}
		try {
			const wrapperComputedStyle =
					window.getComputedStyle(wrapperElement),
				paddingX =
					parseFloat(wrapperComputedStyle.paddingLeft) +
					parseFloat(wrapperComputedStyle.paddingRight),
				paddingY =
					parseFloat(wrapperComputedStyle.paddingTop) +
					parseFloat(wrapperComputedStyle.paddingBottom),
				contentWindow = iframe.contentWindow;
			if (contentWindow) {
				const iframeDocument = contentWindow.document,
					iframeRoot = iframeDocument.getElementsByTagName('html')[0],
					iframeBody = iframeDocument.body;
				wrapperStyle.width = '';
				const bodyStyle = window.getComputedStyle(iframeBody),
					marginX =
						parseFloat(bodyStyle.marginLeft) +
						parseFloat(bodyStyle.marginRight),
					previousOverflow = iframeBody.style.overflow || '';
				iframeBody.style.overflow = 'hidden';
				width = width || iframeBody.scrollWidth + marginX + paddingX;
				wrapperStyle.flex = '0 0 auto';
				wrapperStyle.width = `${width}px`;
				wrapperStyle.height = `${iframeBody.scrollHeight}px`;
				iframeBody.style.overflow = previousOverflow;
				height =
					Math.max(
						iframeRoot.scrollHeight,
						Math.ceil(iframeRoot.getBoundingClientRect().height)
					) + paddingY;
			}
		} catch (_error) {
			// Cross-origin iframe; autosize unavailable.
		}
		if (width || height) {
			Object.assign(wrapperStyle, {
				flex: '0 1 auto',
				width: width ? `${width}px` : '',
				height: height ? `${height}px` : '',
			});
		}
	}
	return {
		init(carouselInstance) {
			carousel = carouselInstance;
			carousel.on('addSlide', onAddSlide);
			carousel.on('attachSlideEl', onAttachSlideEl);
			carousel.on('detachSlideEl', onDetachSlideEl);
			carousel.on('refresh', onRefresh);
		},
		destroy() {
			carousel?.off('addSlide', onAddSlide);
			carousel?.off('attachSlideEl', onAttachSlideEl);
			carousel?.off('detachSlideEl', onDetachSlideEl);
			carousel?.off('refresh', onRefresh);
			carousel = void 0;
		},
	};
};

export { Html };
