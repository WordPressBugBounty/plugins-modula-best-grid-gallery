import { __ } from '@wordpress/i18n';
import { Button } from 'admin-ui';

/**
 * A path of gallery folders before the name of what is shown: each folder
 * can be chosen, the last entry is the current page.
 *
 * @param {{
 *   folders: { id: number, name: string }[],
 *   current: string,
 *   onChoose: (folderId: number) => void,
 * }} props
 */
export function ListingBreadcrumb({ folders, current, onChoose }) {
	return (
		<nav
			className="modula-content-page__breadcrumb"
			aria-label={__('Breadcrumb', 'modula-best-grid-gallery')}
		>
			<ol>
				{folders.map((folder) => (
					<li key={folder.id}>
						<Button
							variant="link"
							onClick={() => onChoose(folder.id)}
						>
							{folder.name}
						</Button>
						<span
							className="modula-content-page__breadcrumb-separator"
							aria-hidden="true"
						>
							›
						</span>
					</li>
				))}
				<li aria-current="page">{current}</li>
			</ol>
		</nav>
	);
}

/**
 * Above the toolbar while a folder or Unfiled is shown: the folder's path
 * (each ancestor can be chosen) and its name.
 *
 * @param {{
 *   heading: { name: string, ancestors: { id: number, name: string }[] },
 *   onChoose: (folderId: number) => void,
 * }} props
 */
export function ListingFolderHeading({ heading, onChoose }) {
	const { name, ancestors } = heading;

	return (
		<div className="modula-content-page__folder-heading">
			{ancestors.length > 0 ? (
				<ListingBreadcrumb
					folders={ancestors}
					current={name}
					onChoose={onChoose}
				/>
			) : null}
			<h2 className="modula-content-page__folder-title">{name}</h2>
		</div>
	);
}
