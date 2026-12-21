import { __ } from '@wordpress/i18n';
import { Button } from 'admin-ui';

/**
 * The "Folders" strip at the left edge of the list area: opens and closes
 * the gallery folders sidebar it controls.
 *
 * @param {{ open: boolean, sidebarId: string, onToggle: () => void }} props
 */
export function ListingFoldersHandle({ open, sidebarId, onToggle }) {
	const label = open
		? __('Hide folders', 'modula-best-grid-gallery')
		: __('Show folders', 'modula-best-grid-gallery');

	return (
		<Button
			variant="ghost"
			className="modula-content-page__folders-handle"
			aria-expanded={open}
			aria-controls={open ? sidebarId : undefined}
			aria-label={label}
			title={label}
			onClick={onToggle}
		>
			<svg
				className="modula-content-page__folders-handle-icon"
				width="17"
				height="17"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.7"
				strokeLinecap="round"
				strokeLinejoin="round"
				aria-hidden="true"
				focusable="false"
			>
				<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
			</svg>
			<span
				className="modula-content-page__folders-handle-text"
				aria-hidden="true"
			>
				{__('Folders', 'modula-best-grid-gallery')}
			</span>
			<svg
				className="modula-content-page__folders-handle-chevron"
				width="14"
				height="14"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="2.2"
				strokeLinecap="round"
				strokeLinejoin="round"
				aria-hidden="true"
				focusable="false"
			>
				<path d="M9 6l6 6-6 6" />
			</svg>
		</Button>
	);
}
