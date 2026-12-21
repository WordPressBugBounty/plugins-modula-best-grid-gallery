/**
 * The image panel's own fields: their names and the empty form values. An
 * `imageEditSection` editor slot entry may name more item fields (`fields`,
 * ADR 0062 part 5; EXIF's and the filters, paid-code-to-pro 34 and 36), never
 * one of these.
 *
 * @package
 */
import {
	ITEM_CSS_CLASS_KEY,
	ITEM_HOVER_PRESET_KEY,
} from '../utils/galleryItemFields';

export const EMPTY_IMAGE_METADATA_VALUES = Object.freeze({
	title: '',
	alt: '',
	description: '',
	link: '',
	target: '0',
	halign: 'center',
	valign: 'middle',
	togglelightbox: '0',
	hide_title: '0',
	video_url: '',
	video_thumbnail: '',
	autoplay_thumbnail: 'inherit',
	autoplay_lightbox: 'inherit',
	loop_video: 'inherit',
	[ITEM_HOVER_PRESET_KEY]: '',
	[ITEM_CSS_CLASS_KEY]: '',
});

/** Item fields the image panel owns. */
export const LITE_IMAGE_FIELD_KEYS = Object.freeze(
	Object.keys(EMPTY_IMAGE_METADATA_VALUES)
);
