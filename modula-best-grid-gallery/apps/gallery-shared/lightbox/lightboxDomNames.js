/**
 * Modula lightbox DOM names for gallery-shared consumers.
 * Re-exports the v1 compat map so skins/JS speak Modula; nodes still carry
 * legacy Fancybox aliases from the library.
 *
 * @package
 */

export {
	ATTR,
	classes,
	elementHasClass,
	legacyClass,
	ownClass,
	selectorFor,
} from '../../modula-lightbox/v1/compat/legacyDom.js';

/** Product shell on the open lightbox (own + legacy alias). */
export const LIGHTBOX_INSTANCE_CLASSES =
	'modula-lightbox-instance modula-fancybox-container';

/** Share dialog root (own + legacy alias). */
export const LIGHTBOX_SHARE_CLASSES =
	'modula-lightbox-share modula-fancybox-share';

/** Share control button prefix (own + legacy alias). */
export const LIGHTBOX_SHARE_BUTTON_CLASSES =
	'modula-lightbox-share__button modula-fancybox-share__button';

/** Comments toggle product class (own + legacy alias). */
export const LIGHTBOX_COMMENTS_BUTTON_CLASSES =
	'modula-lightbox-button modula-fancybox-button';
