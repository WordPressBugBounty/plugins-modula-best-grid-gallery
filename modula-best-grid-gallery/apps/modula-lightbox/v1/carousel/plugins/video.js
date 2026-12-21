/**
 * Carousel plugin: HTML5, YouTube and Vimeo video slides.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { addClass } from '../../utils/addClass.js';
import { isPlainObject } from '../../utils/isPlainObject.js';
import { isString } from '../../utils/isString.js';
import { stringToHtml } from '../../utils/strToHtml.js';

import { classes, ownClass, selectorFor } from '../../compat/legacyDom.js';
const buildQueryString = (url, params = {}) => {
	const parsedUrl = new URL(url),
		urlParams = new URLSearchParams(parsedUrl.search),
		queryParams = new URLSearchParams();
	for (const [key, value] of [...urlParams, ...Object.entries(params)]) {
		const stringValue = value + '';
		if ('t' === key) {
			const timeMatch = stringValue.match(/((\d*)m)?(\d*)s?/);
			if (timeMatch) {
				queryParams.set(
					'start',
					60 * parseInt(timeMatch[2] || '0') +
						parseInt(timeMatch[3] || '0') +
						''
				);
			}
		} else {
			queryParams.set(key, stringValue);
		}
	}
	let queryString = queryParams + '';
	const timeHashMatch = url.match(/#t=((.*)?\d+s)/);
	if (timeHashMatch) {
		queryString += `#t=${timeHashMatch[1]}`;
	}
	return queryString;
};
const DEFAULT_OPTIONS = {
	autoplay: !1,
	html5videoTpl: `<video class="${classes('html5video')}" playsinline controls controlsList="nodownload" poster="{{poster}}">\n    <source src="{{src}}" type="{{format}}" />Sorry, your browser doesn't support embedded videos.</video>`,
	iframeAttr: {
		allow: 'autoplay; fullscreen',
		scrolling: 'no',
		referrerPolicy: 'strict-origin-when-cross-origin',
		credentialless: '',
	},
	vimeo: { byline: 1, color: '00adef', controls: 1, dnt: 1, muted: 0 },
	youtube: { controls: 1, enablejsapi: 1, nocookie: 1, rel: 0, fs: 1 },
};
const Video = () => {
	let carousel,
		hasSettled = !1;
	function getVideoOptions() {
		const videoOptions = carousel?.getOptions().Video;
		return isPlainObject(videoOptions)
			? { ...DEFAULT_OPTIONS, ...videoOptions }
			: DEFAULT_OPTIONS;
	}
	function getCurrentSlide() {
		return carousel?.getPage()?.slides[0];
	}
	const onMessage = (event) => {
		try {
			const messageData = JSON.parse(event.data);
			if ('https://player.vimeo.com' === event.origin) {
				if ('ready' === messageData.event) {
					for (const iframe of Array.from(
						carousel
							?.getContainer()
							?.querySelectorAll(selectorFor('iframe')) || []
					)) {
						if (
							iframe instanceof HTMLIFrameElement &&
							iframe.contentWindow === event.source
						) {
							iframe.dataset.ready = 'true';
						}
					}
				}
			} else if (
				event.origin.match(
					/^https:\/\/(www.)?youtube(-nocookie)?.com$/
				) &&
				'onReady' === messageData.event
			) {
				const playerElement = document.getElementById(messageData.id);
				if (playerElement) {
					playerElement.dataset.ready = 'true';
				}
			}
		} catch (_error) {
			// Cross-origin message parse failure; safe to ignore.
		}
	};
	function onAddSlide(_carousel, slide) {
		const src = slide.src;
		if (!isString(src)) {
			return;
		}
		let videoType = slide.type;
		if (!videoType || 'html5video' === videoType) {
			const html5Match = src.match(/\.(mp4|mov|ogv|webm)((\?|#).*)?$/i);
			if (html5Match) {
				videoType = 'html5video';
				slide.html5videoFormat =
					slide.html5videoFormat ||
					'video/' +
						('ogv' === html5Match[1] ? 'ogg' : html5Match[1]);
			}
		}
		if (!videoType || 'youtube' === videoType) {
			const youtubeMatch = src.match(
				/(youtube\.com|youtu\.be|youtube-nocookie\.com)\/(?:watch\?(?:.*&)?v=|v\/|u\/|shorts\/|embed\/?)?(videoseries\?list=(?:.*)|[\w-]{11}|\?listType=(?:.*)&list=(?:.*))(?:.*)/i
			);
			if (youtubeMatch) {
				const youtubeParams = {
						...getVideoOptions().youtube,
						...(slide.youtube || {}),
					},
					youtubeHost = `www.youtube${youtubeParams.nocookie ? '-nocookie' : ''}.com`,
					queryString = buildQueryString(src, youtubeParams),
					videoId = encodeURIComponent(youtubeMatch[2]);
				slide.videoId = videoId;
				slide.src = `https://${youtubeHost}/embed/${videoId}?${queryString}`;
				slide.thumb =
					slide.thumb ||
					`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
				videoType = 'youtube';
			}
		}
		if (!videoType || 'vimeo' === videoType) {
			const vimeoMatch = src.match(
				/^.+vimeo.com\/(?:\/)?(video\/)?([\d]+)((\/|\?h=)([a-z0-9]+))?(.*)?/
			);
			if (vimeoMatch) {
				const vimeoParams = {
						...getVideoOptions().vimeo,
						...(slide.vimeo || {}),
					},
					queryString = buildQueryString(src, vimeoParams),
					videoId = encodeURIComponent(vimeoMatch[2]),
					privacyHash = vimeoMatch[5] || '';
				slide.videoId = videoId;
				slide.src = `https://player.vimeo.com/video/${videoId}?${privacyHash ? `h=${privacyHash}${queryString ? '&' : ''}` : ''}${queryString}`;
				videoType = 'vimeo';
			}
		}
		slide.type = videoType;
	}
	function onAttachSlideEl(_carousel, slide) {
		if ('html5video' === slide.type) {
			(function (videoSlide) {
				const slideElement = videoSlide.el,
					src = videoSlide.src;
				if (!carousel || !slideElement || !src) {
					return;
				}
				const template =
						videoSlide.html5videoTpl ||
						getVideoOptions().html5videoTpl,
					format =
						videoSlide.html5videoFormat ||
						getVideoOptions().html5videoFormat;
				if (!template) {
					return;
				}
				const poster =
						videoSlide.poster ||
						(videoSlide.thumb && isString(videoSlide.thumb)
							? videoSlide.thumb
							: ''),
					videoElement = stringToHtml(
						template
							.replace(/\{\{src\}\}/gi, src + '')
							.replace(/\{\{format\}\}/gi, format || '')
							.replace(/\{\{poster\}\}/gi, poster + '')
					);
				if (!videoElement) {
					return;
				}
				const wrapperElement = document.createElement('div');
				addClass(wrapperElement, ownClass('html'));
				wrapperElement.append(videoElement);
				videoSlide.contentEl = videoElement;
				videoSlide.htmlEl = wrapperElement;
				addClass(slideElement, `has-${videoSlide.type}`);
				slideElement.prepend(wrapperElement);
				updateDimensions(videoSlide);
				carousel.emit('contentReady', videoSlide);
			})(slide);
		}
		if ('youtube' === slide.type || 'vimeo' === slide.type) {
			(function (videoSlide) {
				const slideElement = videoSlide.el,
					src = videoSlide.src;
				if (!carousel || !slideElement || !src) {
					return;
				}
				const iframe = document.createElement('iframe');
				addClass(iframe, ownClass('iframe'));
				iframe.setAttribute(
					'id',
					`modula-lightbox-iframe_${videoSlide.videoId}`
				);
				for (const [attributeName, attributeValue] of Object.entries(
					getVideoOptions().iframeAttr || {}
				)) {
					iframe.setAttribute(attributeName, attributeValue);
				}
				if ('youtube' === videoSlide.type) {
					iframe.onload = () => {
						if (1 === carousel?.getState()) {
							iframe.contentWindow?.postMessage(
								JSON.stringify({
									event: 'listening',
									id: iframe.getAttribute('id'),
								}),
								'*'
							);
						}
					};
				}
				iframe.onerror = () => {
					carousel?.showError(videoSlide, '{{IFRAME_ERROR}}');
				};
				const wrapperElement = document.createElement('div');
				addClass(wrapperElement, ownClass('html'));
				wrapperElement.append(iframe);
				videoSlide.contentEl = iframe;
				videoSlide.htmlEl = wrapperElement;
				addClass(
					slideElement,
					`has-html has-iframe has-${videoSlide.type}`
				);
				iframe.src = `${videoSlide.src}`;
				slideElement.prepend(wrapperElement);
				updateDimensions(videoSlide);
				carousel.emit('contentReady', videoSlide);
			})(slide);
		}
	}
	function onDetachSlideEl(_carousel, slide) {
		if (
			'html5video' === slide.type ||
			'youtube' === slide.type ||
			'vimeo' === slide.type
		) {
			slide.contentEl?.remove();
			slide.contentEl = void 0;
			slide.htmlEl?.remove();
			slide.htmlEl = void 0;
		}
		if (slide.poller) {
			clearTimeout(slide.poller);
		}
	}
	function onChange() {
		hasSettled = !1;
	}
	function onSettle() {
		if (hasSettled) {
			return;
		}
		hasSettled = !0;
		const currentSlide = getCurrentSlide();
		const shouldAutoplay =
			currentSlide && void 0 !== currentSlide.autoplay
				? currentSlide.autoplay
				: getVideoOptions().autoplay;
		if (!shouldAutoplay) {
			return;
		}
		(function () {
			const slide = getCurrentSlide(),
				slideElement = slide?.el;
			if (slideElement && 'html5video' === slide?.type) {
				try {
					const video = slideElement.querySelector('video');
					if (video) {
						const playPromise = video.play();
						if (void 0 !== playPromise) {
							playPromise
								.then(() => {})
								.catch((_playError) => {
									video.muted = !0;
									video.play();
								});
						}
					}
				} catch (_error) {
					// Autoplay may be blocked by the browser.
				}
			}
			const htmlElement = slide?.htmlEl;
			if (
				htmlElement instanceof HTMLIFrameElement &&
				htmlElement.contentWindow
			) {
				htmlElement.contentWindow.postMessage(
					'{"event":"command","func":"stopVideo","args":""}',
					'*'
				);
			}
		})();
		(function () {
			const slide = getCurrentSlide(),
				slideType = slide?.type,
				slideElement = slide?.el;
			if (
				!slideElement ||
				('youtube' !== slideType && 'vimeo' !== slideType)
			) {
				return;
			}
			const pollPlayer = () => {
				if (
					slide.contentEl &&
					slide.contentEl instanceof HTMLIFrameElement &&
					slide.contentEl.contentWindow
				) {
					let message;
					if ('true' === slide.contentEl.dataset.ready) {
						message =
							'youtube' === slide.type
								? {
										event: 'command',
										func: 'playVideo',
									}
								: {
										method: 'play',
										value: 'true',
									};
						if (message) {
							slide.contentEl.contentWindow.postMessage(
								JSON.stringify(message),
								'*'
							);
						}
						slide.poller = void 0;
						return;
					}
					if ('youtube' === slide.type) {
						message = {
							event: 'listening',
							id: slide.contentEl.getAttribute('id'),
						};
						slide.contentEl.contentWindow.postMessage(
							JSON.stringify(message),
							'*'
						);
					}
				}
				slide.poller = setTimeout(pollPlayer, 250);
			};
			pollPlayer();
		})();
	}
	function updateDimensions(slide) {
		const htmlElement = slide?.htmlEl;
		if (
			!slide ||
			!htmlElement ||
			('html5video' !== slide.type &&
				'youtube' !== slide.type &&
				'vimeo' !== slide.type)
		) {
			return;
		}
		htmlElement.style.aspectRatio = '';
		htmlElement.style.width = '';
		htmlElement.style.height = '';
		htmlElement.style.maxWidth = '';
		htmlElement.style.maxHeight = '';
		if (slide.width) {
			let maxWidth = `${slide.width}`;
			if (maxWidth.match(/^\d+$/)) {
				maxWidth += 'px';
			}
			htmlElement.style.maxWidth = `${maxWidth}`;
		}
		if (slide.height) {
			let maxHeight = `${slide.height}`;
			if (maxHeight.match(/^\d+$/)) {
				maxHeight += 'px';
			}
			htmlElement.style.maxHeight = `${maxHeight}`;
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
	function onRefresh() {
		updateDimensions(getCurrentSlide());
	}
	return {
		init(carouselInstance) {
			carousel = carouselInstance;
			carousel.on('addSlide', onAddSlide);
			carousel.on('attachSlideEl', onAttachSlideEl);
			carousel.on('detachSlideEl', onDetachSlideEl);
			carousel.on('ready', onSettle);
			carousel.on('change', onChange);
			carousel.on('settle', onSettle);
			carousel.on('refresh', onRefresh);
			window.addEventListener('message', onMessage);
		},
		destroy() {
			carousel?.off('addSlide', onAddSlide);
			carousel?.off('attachSlideEl', onAttachSlideEl);
			carousel?.off('detachSlideEl', onDetachSlideEl);
			carousel?.off('ready', onSettle);
			carousel?.off('change', onChange);
			carousel?.off('settle', onSettle);
			carousel?.off('refresh', onRefresh);
			window.removeEventListener('message', onMessage);
			carousel = void 0;
		},
	};
};

export { Video };
