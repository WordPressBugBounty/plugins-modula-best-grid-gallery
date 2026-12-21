/**
 * Wrap upload.php `.wrap` with a sidebar + content layout.
 */

import {
	MEDIA_LAYOUT_STACKED_MAX_WIDTH,
	syncMediaLayoutRemainingHeight,
} from './sidebarChrome';

const STACKED_MEDIA_QUERY = `(max-width: ${MEDIA_LAYOUT_STACKED_MAX_WIDTH}px)`;

/**
 * @param {Document}    doc    Document.
 * @param {HTMLElement} layout Media layout host.
 * @return {void}
 */
function syncRemainingHeight(doc, layout) {
	const footer = doc.getElementById('wpfooter');
	const stacked =
		doc.defaultView?.matchMedia?.(STACKED_MEDIA_QUERY)?.matches === true;
	syncMediaLayoutRemainingHeight(layout, footer, stacked);
}

/**
 * Keep the layout column filled to just above `#wpfooter` on desktop.
 *
 * @param {Document}    doc    Document.
 * @param {HTMLElement} layout Media layout host.
 * @return {void}
 */
function bindRemainingHeight(doc, layout) {
	const sync = () => syncRemainingHeight(doc, layout);
	sync();

	const view = doc.defaultView;
	if (view && typeof view.addEventListener === 'function') {
		view.addEventListener('resize', sync);
	}

	if (typeof ResizeObserver === 'function') {
		const observer = new ResizeObserver(sync);
		observer.observe(layout);
		const bodyContent = doc.getElementById('wpbody-content');
		if (bodyContent) {
			observer.observe(bodyContent);
		}
	}
}

/**
 * Wrap upload.php `.wrap` with a sidebar + content layout.
 *
 * @param {Document} doc Document.
 * @return {HTMLElement|null} Sidebar mount node.
 */
export function mountMediaLibraryLayout(doc = document) {
	const existing = doc.getElementById('wpchill-folders-sidebar-root');
	if (existing) {
		return existing;
	}

	const wrap = doc.querySelector('#wpbody-content > .wrap');
	if (!wrap || !wrap.parentNode) {
		return null;
	}

	const layout = doc.createElement('div');
	layout.className = 'wpchill-folders-media-layout';

	const sidebar = doc.createElement('aside');
	sidebar.id = 'wpchill-folders-sidebar-root';
	sidebar.className = 'wpchill-folders-sidebar';

	const content = doc.createElement('div');
	content.className = 'wpchill-folders-media-content';

	wrap.parentNode.insertBefore(layout, wrap);
	layout.appendChild(sidebar);
	layout.appendChild(content);
	content.appendChild(wrap);

	bindRemainingHeight(doc, layout);

	return sidebar;
}

/**
 * The place for the header above the grid (what is open, the selection bar,
 * the move message): under WordPress's page title, before the grid or the
 * list table. Grid and list mode both print `hr.wp-header-end` there;
 * WordPress moves its admin notices after it, so they stay above the header.
 *
 * @param {Document} doc Document.
 * @return {HTMLElement|null} Header mount node.
 */
export function mountMediaLibraryContext(doc = document) {
	const existing = doc.getElementById('wpchill-folders-context-root');
	if (existing) {
		return existing;
	}

	const wrap = doc.querySelector('#wpbody-content .wrap');
	if (!wrap) {
		return null;
	}

	const root = doc.createElement('div');
	root.id = 'wpchill-folders-context-root';

	const headerEnd = wrap.querySelector(':scope > hr.wp-header-end');
	if (headerEnd) {
		headerEnd.after(root);
	} else {
		wrap.prepend(root);
	}

	return root;
}
