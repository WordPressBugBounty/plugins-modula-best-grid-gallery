import {
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from '@wordpress/element';
import { useForm } from '@tanstack/react-form';
import { captionToPlainString } from '../utils/captionToPlainString';
import { useWpMediaAttachmentQuery } from '../query/useWpMediaAttachmentQuery';
import {
	focusedImageMetadataProtectedFieldName,
	mergeMediaHydrationPreservingLocalEdits,
	shouldApplyImageMetadataExternalReset,
} from '../utils/imageMetadataMediaHydration';
import {
	ITEM_CSS_CLASS_KEY,
	ITEM_HOVER_PRESET_KEY,
} from '../utils/galleryItemFields';
import { imageEditSectionFieldKeys } from '../utils/imageEditSectionFields';
import { EMPTY_IMAGE_METADATA_VALUES } from './imageMetadataFields';

/**
 * The empty values: the panel's own fields and those its Pro sections name
 * (`imageEditSection` `fields`, such as EXIF's).
 *
 * @return {Object} Form values.
 */
function emptyValues() {
	const values = { ...EMPTY_IMAGE_METADATA_VALUES };
	for (const key of imageEditSectionFieldKeys()) {
		values[key] = '';
	}
	return values;
}

function triStateFromItem(v, fallback) {
	if (v === undefined || v === null || v === '') {
		return fallback;
	}
	const s = String(v).toLowerCase();
	if (s === 'inherit' || s === 'on' || s === 'off') {
		return s;
	}
	return fallback;
}

/**
 * @param {Object|null} item Redux gallery row.
 * @return {Object} Form values.
 */
export function defaultImageMetadataValuesFromItem(item) {
	if (!item) {
		return emptyValues();
	}
	return buildValuesFromItem(item);
}

/**
 * @param {Object} item
 * @return {Object} Form values: the panel's own fields, then its sections'
 *                  as the row stores them.
 */
function buildValuesFromItem(item) {
	const sectionValues = {};
	for (const key of imageEditSectionFieldKeys()) {
		sectionValues[key] =
			item[key] === undefined || item[key] === null ? '' : item[key];
	}
	return {
		...emptyValues(),
		...sectionValues,
		title: captionToPlainString(item.title),
		alt: item.alt || '',
		description:
			captionToPlainString(item.description) ||
			captionToPlainString(item.caption) ||
			'',
		link: item.link || '',
		target: String(item.target ?? '0'),
		halign: item.halign || 'center',
		valign: item.valign || 'middle',
		togglelightbox: String(item.togglelightbox ?? '0'),
		hide_title: String(item.hide_title ?? '0'),
		video_url: item.video_url || '',
		video_thumbnail:
			item.video_thumbnail ||
			item.videoThumbnailUrl ||
			item.video_thumbnail_url ||
			'',
		autoplay_thumbnail: triStateFromItem(
			item.autoplay_thumbnail,
			'inherit'
		),
		autoplay_lightbox: triStateFromItem(item.autoplay_lightbox, 'inherit'),
		loop_video: triStateFromItem(item.loop_video, 'inherit'),
		[ITEM_HOVER_PRESET_KEY]: item[ITEM_HOVER_PRESET_KEY] || '',
		[ITEM_CSS_CLASS_KEY]: item[ITEM_CSS_CLASS_KEY] || '',
	};
}

/**
 * @param {Object}      prev Form values.
 * @param {Object}      m    WP media REST object.
 * @param {Object|null} item
 * @return {Object} Form values.
 */
function mergeWpMediaTitleAltDescription(prev, m, item) {
	const titleFromItem = captionToPlainString(item?.title);
	const descriptionFromItem =
		captionToPlainString(item?.description) ||
		captionToPlainString(item?.caption) ||
		'';

	return {
		...prev,
		title: titleFromItem || captionToPlainString(m.title) || '',
		// Gallery row wins over cached WP attachment (per-gallery overrides).
		alt: item?.alt ?? m.alt_text ?? '',
		description:
			descriptionFromItem || captionToPlainString(m.caption) || '',
	};
}

/**
 * TanStack Form for image metadata modal + WP media hydration via TanStack Query.
 *
 * @param {boolean}     isOpen
 * @param {number|null} storeIndex
 * @param {Object|null} item
 * @param {number}      attachmentId
 */
export function useImageMetadataForm(isOpen, storeIndex, item, attachmentId) {
	const itemRef = useRef(item);
	itemRef.current = item;

	const mediaQuery = useWpMediaAttachmentQuery(attachmentId, {
		enabled: isOpen && Boolean(attachmentId),
	});

	const itemFingerprint =
		isOpen && item && storeIndex !== null && storeIndex !== undefined
			? `${storeIndex}:${item.id}`
			: '';

	const valuesFromItem = useMemo(() => {
		if (!itemFingerprint || !item) {
			return emptyValues();
		}
		return buildValuesFromItem(item);
	}, [itemFingerprint, item]);

	const form = useForm({
		defaultValues: valuesFromItem,
	});

	const itemFingerprintRef = useRef(/** @type {string|null} */ (null));
	const mediaHydratedFingerprintRef = useRef('');
	// Form values when this row's panel opened: the first media hydration keeps
	// fields that moved away from them (typed before the media response).
	const openingValuesRef = useRef(/** @type {Object|null} */ (null));

	useLayoutEffect(() => {
		if (!itemFingerprint) {
			itemFingerprintRef.current = itemFingerprint;
			return;
		}
		if (itemFingerprint === itemFingerprintRef.current) {
			return;
		}
		itemFingerprintRef.current = itemFingerprint;
		const row = itemRef.current;
		if (row) {
			openingValuesRef.current = buildValuesFromItem(row);
			form.reset(openingValuesRef.current);
		}
	}, [itemFingerprint, form]);

	useEffect(() => {
		if (
			!mediaQuery.isSuccess ||
			!mediaQuery.data ||
			Number(mediaQuery.data.id) !== attachmentId
		) {
			return;
		}
		if (!itemFingerprint) {
			mediaHydratedFingerprintRef.current = '';
			return;
		}
		// Base must come from the gallery row, not form.state: `reset` from the
		// fingerprint effect may not have flushed before this effect runs, so
		// `form.state.values` can still be the empty values and would wipe toggles.
		const base = defaultImageMetadataValuesFromItem(itemRef.current);
		const merged = mergeWpMediaTitleAltDescription(
			base,
			mediaQuery.data,
			itemRef.current
		);
		const focused = focusedImageMetadataProtectedFieldName(
			typeof document !== 'undefined' ? document.activeElement : null
		);
		const isNewRow =
			itemFingerprint !== mediaHydratedFingerprintRef.current;
		if (isNewRow) {
			mediaHydratedFingerprintRef.current = itemFingerprint;
			form.reset(
				mergeMediaHydrationPreservingLocalEdits({
					focusedProtectedKey: focused,
					currentValues: form.state.values,
					openingValues: openingValuesRef.current,
					hydratedValues: merged,
				})
			);
			return;
		}
		if (
			!shouldApplyImageMetadataExternalReset({
				focusedProtectedKey: focused,
				currentValues: form.state.values,
				incomingValues: merged,
			})
		) {
			return;
		}
		form.reset(merged);
		// `form` is stable from useForm; omit from deps to avoid redundant resets.
		// eslint-disable-next-line react-hooks/exhaustive-deps -- form.reset only
	}, [
		isOpen,
		itemFingerprint,
		mediaQuery.isSuccess,
		mediaQuery.dataUpdatedAt,
		attachmentId,
	]);

	return { form, mediaQuery };
}
