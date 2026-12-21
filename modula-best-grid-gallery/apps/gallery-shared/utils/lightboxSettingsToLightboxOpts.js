/**
 * Map grouped v2 lightbox settings to @modula-lightbox v6 Lightbox options.
 *
 * @package
 */
import {
	buildLightboxV1OptsFromFlat,
	callerLightboxChrome,
} from '../lightbox/buildLightboxV1Opts';
import { applyLightboxOptionsHooks } from '../modules/galleryModuleHooks';
import { galleryModules } from '../modules/galleryModules';
import { isNonDefaultLightboxChrome } from './lightboxChromeId';

/**
 * @param {*} value
 * @return {boolean}
 */
export function isLightboxToggleOn(value) {
	if (value === true || value === 1 || value === '1') {
		return true;
	}
	if (typeof value === 'string' && value.toLowerCase().trim() === 'true') {
		return true;
	}
	return false;
}

/**
 * Whether lightbox should open for the editor preview viewport (openOn gating).
 *
 * @param {string}                      openOn
 * @param {'desktop'|'tablet'|'mobile'} previewViewport
 * @return {boolean}
 */
export function isLightboxOpenAllowedOnPreviewViewport(
	openOn,
	previewViewport
) {
	const mode =
		typeof openOn === 'string' && openOn.trim() !== ''
			? openOn.trim()
			: 'both';
	if (mode === 'desktop') {
		return previewViewport === 'desktop' || previewViewport === 'tablet';
	}
	if (mode === 'mobile') {
		return previewViewport === 'mobile';
	}
	return true;
}

/**
 * Toolbar share follows `lightbox.share` when set; legacy galleries fall back to Social.
 *
 * @param {Object} lightbox
 * @param {Object} social
 * @return {boolean}
 */
function isLightboxToolbarShareOn(lightbox, social) {
	if (lightbox && Object.prototype.hasOwnProperty.call(lightbox, 'share')) {
		return isLightboxToggleOn(lightbox.share);
	}
	return isLightboxToggleOn(social?.enableSocial);
}

/**
 * Chrome id from grouped settings. Only an exact `framed`, `full-bleed`, or
 * `detail` selects that shell. Anything else, including a padded id, returns
 * '' so the open keeps today's shell, including comments and thumbnails
 * beside the slide.
 *
 * @param {Object} settings Grouped gallery settings.
 * @return {string} A non-default chrome id, or ''.
 */
function lightboxChromeFromSettings(settings) {
	const raw = settings?.lightbox?.chrome;
	if (!isNonDefaultLightboxChrome(raw)) {
		return '';
	}
	return raw;
}

/**
 * Gallery title passed as the gallery name. An empty title omits the name.
 *
 * @param {Object} opts Open options. `galleryTitle` wins; otherwise `metadata.galleryTitle`.
 * @return {string|undefined} The name, or undefined when the title is missing or blank.
 */
function galleryNameFromTitle(opts) {
	let title;
	if (typeof opts.galleryTitle === 'string') {
		title = opts.galleryTitle;
	} else if (typeof opts.metadata?.galleryTitle === 'string') {
		title = opts.metadata.galleryTitle;
	}

	if (typeof title === 'string') {
		const name = title.trim();
		return name === '' ? undefined : name;
	}
	if (
		typeof opts.galleryName === 'string' &&
		opts.galleryName.trim() !== ''
	) {
		return opts.galleryName.trim();
	}
	return undefined;
}

/**
 * Build legacy flat keys from grouped settings (PHP enhancer parity).
 *
 * @param {Object} settings Grouped gallery settings.
 * @return {Object}
 */
function groupedLightboxToFlatKeys(settings) {
	const lightbox = settings?.lightbox || {};
	const social = settings?.social || {};
	const comments = settings?.comments || {};
	const video = settings?.video || {};

	// Image Guardian's lightbox protection is Pro's module (ADR 0062).
	const flat = {
		lightbox: lightbox.lightbox || 'fancybox',
		loop_lightbox: isLightboxToggleOn(lightbox.loop) ? 1 : 0,
		lightbox_toolbar: isLightboxToggleOn(lightbox.toolbar) ? 1 : 0,
		lightbox_infobar:
			isLightboxToggleOn(lightbox.toolbar) &&
			isLightboxToggleOn(lightbox.infobar)
				? 1
				: 0,
		lightbox_thumbs: isLightboxToggleOn(lightbox.thumbs) ? 1 : 0,
		lightbox_close:
			isLightboxToggleOn(lightbox.toolbar) &&
			isLightboxToggleOn(lightbox.close)
				? 1
				: 0,
		lightbox_keyboard: 1,
		lightbox_wheel: 1,
		lightbox_clickSlide: isLightboxToggleOn(lightbox.clickSlide) ? 1 : 0,
		lightbox_thumbsAutoStart: isLightboxToggleOn(lightbox.showThumbnails)
			? 1
			: 0,
		lightbox_thumbsPosition: lightbox.thumbsPosition || 'bottom',
		lightbox_animationEffect: lightbox.animationEffect ?? 'false',
		lightbox_transitionEffect: lightbox.transitionEffect || 'fade',
		lightbox_touch: 1,
		lightbox_background_color: lightbox.backgroundColor || '',
		showTitleLightbox: isLightboxToggleOn(lightbox.showTitle) ? 1 : 0,
		showCaptionLightbox: isLightboxToggleOn(lightbox.showCaption) ? 1 : 0,
		captionPosition: lightbox.captionPosition || 'left',
		show_navigation: isLightboxToggleOn(lightbox.showNavigation) ? 1 : 0,
		open_Lightbox_on: lightbox.openOn || 'both',
		doubleClick: isLightboxToggleOn(lightbox.doubleClick) ? 1 : 0,
		enable_fullscreen: isLightboxToggleOn(lightbox.enableFullscreen)
			? 1
			: 0,
		open_fullscreen: isLightboxToggleOn(lightbox.openFullscreen) ? 1 : 0,
		lightbox_share: isLightboxToolbarShareOn(lightbox, social) ? 1 : 0,
		lightbox_facebook: isLightboxToggleOn(social.enableFacebook) ? 1 : 0,
		lightbox_twitter: isLightboxToggleOn(social.enableTwitter) ? 1 : 0,
		lightbox_whatsapp: isLightboxToggleOn(social.enableWhatsapp) ? 1 : 0,
		lightbox_linkedin: isLightboxToggleOn(social.enableLinkedin) ? 1 : 0,
		lightbox_pinterest: isLightboxToggleOn(social.enablePinterest) ? 1 : 0,
		lightbox_email: isLightboxToggleOn(social.enableEmail) ? 1 : 0,
		email_subject:
			typeof social.emailSubject === 'string' ? social.emailSubject : '',
		email_message:
			typeof social.emailMessage === 'string' ? social.emailMessage : '',
		comment_status: isLightboxToggleOn(comments.commentStatus) ? 1 : 0,
		toggle_comments: isLightboxToggleOn(comments.toggleComments) ? 1 : 0,
		start_collapsed: isLightboxToggleOn(comments.startCollapsed) ? 1 : 0,
		'autoplay-videos': isLightboxToggleOn(video.autoplayVideos) ? 1 : 0,
		'loop-videos': isLightboxToggleOn(video.loopVideos) ? 1 : 0,
	};

	return flat;
}

/**
 * @param {Object}                      settings               Grouped gallery settings.
 * @param {Object}                      [opts]
 * @param {number}                      [opts.galleryId]
 * @param {'desktop'|'tablet'|'mobile'} [opts.previewViewport]
 * @param {boolean}                     [opts.editorPreview]
 * @param {Object}                      [opts.galleryComments] Pro Comments runtime payload from bootstrap metadata.
 * @param {Object}                      [opts.metadata]        The gallery payload's metadata. `galleryTitle` is the gallery name.
 * @param {string}                      [opts.galleryTitle]    Gallery title. Wins over `metadata.galleryTitle`. Blank omits the name.
 * @param {string}                      [opts.galleryName]     Name used only when no gallery title was passed.
 * @param {Object}                      [opts.l10n]            Lightbox texts the server translated. Only the chrome's texts are taken.
 * @return {Object} Lightbox v6 options (runtime layout applied in prepareModulaLightboxV1). The chrome is `settings.lightbox.chrome`.
 */
export function lightboxSettingsToLightboxOpts(settings, opts = {}) {
	const flat = groupedLightboxToFlatKeys(settings || {});
	flat.gallery_id = opts.galleryId;
	if (opts.galleryComments && typeof opts.galleryComments === 'object') {
		flat.galleryComments = opts.galleryComments;
	}

	const chrome = lightboxChromeFromSettings(settings || {});
	const galleryName = galleryNameFromTitle(opts);
	const options = buildLightboxV1OptsFromFlat(flat, {
		editorPreview: opts.editorPreview,
		l10n: opts.l10n,
		...(chrome !== '' ? { lightboxChrome: chrome } : {}),
		...(galleryName !== undefined ? { galleryName } : {}),
	});

	// What the gallery's modules add (the slideshow and zoom are Pro's modules, ADR 0062).
	return applyLightboxOptionsHooks(galleryModules(opts.galleryId), options, {
		settings: settings || null,
		galleryId: opts.galleryId,
		editorPreview: Boolean(opts.editorPreview),
		metadata:
			opts.metadata && typeof opts.metadata === 'object'
				? opts.metadata
				: null,
	});
}

/**
 * Copy a caller's chrome id and gallery name onto options that were not rebuilt.
 *
 * @param {Object} lightboxOpts Options already built for the open.
 * @param {Object} args         Open arguments.
 * @return {Object} Those options, plus the caller's chrome fields when present.
 */
function withCallerLightboxChrome(lightboxOpts, args) {
	const fields = callerLightboxChrome(args);
	if (Object.keys(fields).length === 0) {
		return lightboxOpts;
	}
	return { ...lightboxOpts, ...fields };
}

/**
 * Hybrid open-time opts: grouped settings win over pre-built lightboxOpts.
 *
 * `settingsToConfig` may still attach lightboxOpts for CSS / toggle helpers.
 * At open, pass settings when available so remap is the source of truth.
 *
 * @param {Object}                      [args]
 * @param {Object|null|undefined}       [args.settings]        Grouped gallery settings.
 * @param {Object|null|undefined}       [args.lightboxOpts]    Pre-built Lightbox v6 opts.
 * @param {number}                      [args.galleryId]
 * @param {'desktop'|'tablet'|'mobile'} [args.previewViewport]
 * @param {boolean}                     [args.editorPreview]
 * @param {Object}                      [args.galleryComments]
 * @param {Object}                      [args.metadata]        The gallery payload's metadata. `galleryTitle` is the gallery name when settings are present.
 * @param {string}                      [args.lightboxChrome]  Chrome id used only when grouped settings are absent.
 * @param {string}                      [args.galleryName]     Gallery name used only when settings are absent, or no title was passed.
 * @return {Object}
 */
export function resolveModulaLightboxOpts(args = {}) {
	const settings = args.settings;
	if (
		settings !== null &&
		settings !== undefined &&
		typeof settings === 'object'
	) {
		const fromOpts =
			args.lightboxOpts &&
			typeof args.lightboxOpts === 'object' &&
			args.lightboxOpts.galleryComments &&
			typeof args.lightboxOpts.galleryComments === 'object'
				? args.lightboxOpts.galleryComments
				: undefined;
		return lightboxSettingsToLightboxOpts(settings, {
			galleryId: args.galleryId,
			previewViewport: args.previewViewport,
			editorPreview: args.editorPreview,
			galleryComments: args.galleryComments || fromOpts,
			metadata: args.metadata,
			galleryName: args.galleryName,
			// The texts the pre-built options took from the server's lightbox l10n.
			l10n: args.lightboxOpts?.l10n,
		});
	}
	const lightboxOpts = args.lightboxOpts;
	if (
		lightboxOpts !== null &&
		lightboxOpts !== undefined &&
		typeof lightboxOpts === 'object'
	) {
		return withCallerLightboxChrome(lightboxOpts, args);
	}
	return withCallerLightboxChrome({}, args);
}

/**
 * Resolved lightbox backdrop color for editor preview.
 *
 * @param {Object} settings
 * @return {string}
 */
export function lightboxPreviewBackgroundColor(settings) {
	const lightbox = settings?.lightbox || {};
	if (
		typeof lightbox.backgroundColor === 'string' &&
		lightbox.backgroundColor.trim() !== ''
	) {
		return lightbox.backgroundColor.trim();
	}
	return '';
}

/**
 * CSS variables for preview-only lightbox chrome (background).
 *
 * @param {Object} settings
 * @return {Object} style object for preview host.
 */
export function lightboxPreviewDynamicStyles(settings) {
	const backgroundColor = lightboxPreviewBackgroundColor(settings);
	/** @type {Record<string, string>} */
	const style = {};

	if (backgroundColor !== '') {
		style['--modula-lightbox-backdrop-bg'] = backgroundColor;
		style['--modula-lightbox-bg'] = backgroundColor;
		style['--modula-lightbox-opacity'] = '1';
		style['--fancybox-backdrop-bg'] = backgroundColor;
		style['--fancybox-bg'] = backgroundColor;
		style['--fancybox-opacity'] = '1';
	}

	return style;
}

/**
 * Whether prev/next nav should show in preview (CSS parity).
 *
 * @param {Object} settings
 * @return {boolean}
 */
export function lightboxPreviewShowNavigation(settings) {
	return isLightboxToggleOn(settings?.lightbox?.showNavigation);
}

/**
 * Position aligns the caption text. `alignSelf` moves a viewport-wide caption
 * (video, iframe and HTML slides, and every slide below 768px); an image's
 * caption from 768px up takes the image's column instead
 * (`_modula-lightbox-v1.scss`), so only `textAlign` applies to it.
 *
 * @param {string} [captionPosition]
 * @return {{ alignSelf: 'flex-start'|'center'|'flex-end', textAlign: 'left'|'center'|'right' }}
 */
export function resolveLightboxCaptionPositionAlignment(captionPosition) {
	const pos =
		typeof captionPosition === 'string' && captionPosition.trim() !== ''
			? captionPosition.trim()
			: 'left';
	if (pos === 'right') {
		return { alignSelf: 'flex-end', textAlign: 'right' };
	}
	if (pos === 'center') {
		return { alignSelf: 'center', textAlign: 'center' };
	}
	return { alignSelf: 'flex-start', textAlign: 'left' };
}

/**
 * Horizontal inset from the viewport for a viewport-wide caption; an image's
 * caption from 768px up matches the image's column instead.
 */
export const MODULA_LIGHTBOX_CAPTION_GUTTER = 'clamp(16px, 4vw, 40px)';

/**
 * CSS custom properties for lightbox caption position (Lightbox v6 `.modula-lightbox__caption`).
 *
 * @param {Object} settings
 * @return {Record<string, string>}
 */
export function lightboxCaptionPositionCssVars(settings) {
	const { alignSelf, textAlign } = resolveLightboxCaptionPositionAlignment(
		settings?.lightbox?.captionPosition
	);
	return {
		'--modula-lightbox-caption-gutter': MODULA_LIGHTBOX_CAPTION_GUTTER,
		'--modula-lightbox-caption-align': alignSelf,
		'--modula-lightbox-caption-text-align': textAlign,
	};
}

/**
 * Caption align-self for Lightbox caption (flex).
 *
 * @param {Object} settings
 * @return {'flex-start'|'center'|'flex-end'}
 */
export function lightboxPreviewCaptionAlignSelf(settings) {
	return resolveLightboxCaptionPositionAlignment(
		settings?.lightbox?.captionPosition
	).alignSelf;
}
