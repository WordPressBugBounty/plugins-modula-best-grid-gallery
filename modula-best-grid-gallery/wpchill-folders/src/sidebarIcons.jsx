/**
 * The Media Library sidebar's line icons, drawn after artboard 22 (24px
 * grid, 1.7 stroke). Decorative: every one is `aria-hidden`; the control or
 * row around it carries the name.
 */

const ICON_PATHS = {
	all: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4',
	unfiled: 'M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5',
	folder: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z',
	'new-folder':
		'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2zM12 10v6M9 13h6',
	star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z',
	cloud: 'M7 18h10a4 4 0 00.6-7.95A6 6 0 006.2 9.1 4.5 4.5 0 007 18z',
	file: 'M6 3h8l4 4v14H6zM14 3v4h4',
	more: 'M12 5.5v.01M12 12v.01M12 18.5v.01',
	plus: 'M12 5v14M5 12h14',
	tag: 'M3 12V4h8l10 10-8 8zM7.5 7.5v.01',
	unused: 'M12 3a9 9 0 110 18 9 9 0 010-18zM5.6 5.6l12.8 12.8',
	duplicates: 'M8 8h12v12H8zM4 16V4h12',
	// A host section row (artboard 22's stacked cover).
	stack: 'M8 8h12v11H8zM5 16V5h12',
	link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
	'collapse-sidebar': 'M15 18l-6-6 6-6',
	'expand-sidebar': 'M9 18l6-6-6-6',
	// A section's Expand all (chevrons apart) and Collapse all (together).
	'expand-all': 'M8 9l4-4 4 4M8 15l4 4 4-4',
	'collapse-all': 'M8 5l4 4 4-4M8 19l4-4 4 4',
	// Dismisses a finished transfer's line.
	close: 'M6 6l12 12M18 6L6 18',
};

/**
 * @param {unknown} name Icon name (a host may name one for its row mark).
 * @return {boolean} Whether the sidebar draws an icon of that name.
 */
export function hasSidebarIcon(name) {
	return (
		typeof name === 'string' &&
		Object.prototype.hasOwnProperty.call(ICON_PATHS, name)
	);
}

/**
 * @param {Object}                  props
 * @param {keyof typeof ICON_PATHS} props.name
 * @param {number}                  [props.size]
 * @param {string}                  [props.color] Stroke colour (a media folder colour); the text colour by default.
 * @return {import('@wordpress/element').JSX.Element} Icon.
 */
export function SidebarIcon({ name, size = 16, color }) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke={color || 'currentColor'}
			strokeWidth={'more' === name ? 2.6 : 1.7}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			<path d={ICON_PATHS[name]} />
		</svg>
	);
}
