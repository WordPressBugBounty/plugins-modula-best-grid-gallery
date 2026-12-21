/**
 * Canvas tiles of images the gallery cannot show (the attachment was
 * deleted, or its file has no URL): the editor bootstrap keeps them as
 * `unavailable` items so a save does not erase them, and this chrome says so
 * on the tile instead of an empty box. The tile's own trash button removes
 * it. Editor only: visitor galleries leave such items out.
 *
 * @package
 */

import { useCallback, useContext } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { GalleryItemChromeContext } from 'gallery-shared/context/GalleryItemChromeContext';

/*
 * The tile has no image to size it, so the chrome gives it a 4:3 box in flow
 * (capped by a tile whose layout fixes its height) and paints the state over
 * the whole tile. Clicks pass through to the tile and its admin toolbar.
 */
const SIZER_STYLE = {
	display: 'block',
	width: '100%',
	aspectRatio: '4 / 3',
	maxHeight: '100%',
};

const OVERLAY_STYLE = {
	position: 'absolute',
	inset: 0,
	display: 'flex',
	flexDirection: 'column',
	alignItems: 'center',
	justifyContent: 'center',
	gap: '4px',
	padding: '8px',
	boxSizing: 'border-box',
	textAlign: 'center',
	background: '#f0f0f1',
	border: '1px dashed #8c8f94',
	borderRadius: 'inherit',
	color: '#50575e',
	fontSize: '12px',
	lineHeight: 1.4,
	pointerEvents: 'none',
};

/**
 * @param {Object} itemData A canvas item.
 * @return {boolean} Whether the editor bootstrap flagged it as an image it cannot show.
 */
export function isUnavailableGalleryItem(itemData) {
	return itemData?.unavailable === true;
}

/**
 * The "Unavailable" state drawn on such a tile.
 */
export function UnavailableItemChrome() {
	return (
		<>
			<span
				className="modula-gallery-item-unavailable__sizer"
				style={SIZER_STYLE}
				aria-hidden="true"
			/>
			<div
				className="modula-gallery-item-unavailable"
				style={OVERLAY_STYLE}
			>
				<strong>{__('Unavailable', 'modula-best-grid-gallery')}</strong>
				<span>
					{__(
						'This file was deleted or cannot be reached. Remove it from the gallery.',
						'modula-best-grid-gallery'
					)}
				</span>
			</div>
		</>
	);
}

/**
 * Draws the unavailable state on unavailable tiles inside it, and the
 * enclosing tile chrome (the watermark preview) on every other tile.
 *
 * @param {{ children: import('react').ReactNode }} props
 */
export function UnavailableItemChromeProvider({ children }) {
	const renderEnclosingChrome = useContext(GalleryItemChromeContext);
	const renderChrome = useCallback(
		(itemData) => {
			if (isUnavailableGalleryItem(itemData)) {
				return <UnavailableItemChrome />;
			}
			return renderEnclosingChrome
				? renderEnclosingChrome(itemData)
				: null;
		},
		[renderEnclosingChrome]
	);

	return (
		<GalleryItemChromeContext.Provider value={renderChrome}>
			{children}
		</GalleryItemChromeContext.Provider>
	);
}
