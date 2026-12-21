/**
 * The `canvasOverlay` editor slot (ADR 0062 part 5): chrome Pro draws over
 * the preview canvas's image tiles, such as the watermark preview. Each entry
 * runs its `useTileChrome( { settings } )` hook in a component of its own (so
 * a late registration adds a component rather than a hook call), and its
 * renderer joins the tile chrome around it. Editor only: visitor galleries
 * never provide tile chrome.
 *
 * @package
 */

import { useContext, useMemo } from '@wordpress/element';
import { GalleryItemChromeContext } from 'gallery-shared/context/GalleryItemChromeContext';
import { useEditorSlot } from '../../hooks/useEditorSlot';
import { chainTileChrome } from '../../logic/chainTileChrome';

/**
 * @param {Object}                    props
 * @param {Object}                    props.entry    A `canvasOverlay` entry.
 * @param {Object|undefined}          props.settings The gallery's grouped settings, live.
 * @param {import('react').ReactNode} props.children The canvas.
 */
function CanvasOverlayEntry({ entry, settings, children }) {
	const own = entry.useTileChrome({ settings });
	const enclosing = useContext(GalleryItemChromeContext);
	const chained = useMemo(
		() => chainTileChrome(enclosing, own),
		[enclosing, own]
	);
	return (
		<GalleryItemChromeContext.Provider value={chained}>
			{children}
		</GalleryItemChromeContext.Provider>
	);
}

/**
 * @param {Object}                    props
 * @param {Object|undefined}          props.settings The gallery's grouped settings, live.
 * @param {import('react').ReactNode} props.children The canvas.
 */
export function CanvasOverlaySlot({ settings, children }) {
	const entries = useEditorSlot('canvasOverlay');
	return entries.reduceRight(
		(inner, entry) => (
			<CanvasOverlayEntry
				key={entry.id}
				entry={entry}
				settings={settings}
			>
				{inner}
			</CanvasOverlayEntry>
		),
		children
	);
}
