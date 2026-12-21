import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { MenuItem, MenuSearch } from 'admin-ui';
import { filterFolderTargets } from './listingGalleryFiling';

/**
 * @typedef {Object} ListingFolderFiling What Move to folder needs from the page while galleries can be filed.
 * @property {() => import('./listingGalleryFiling').FolderMoveTarget[]}          moveTargets   Unfiled, then the folder tree (the organizer's).
 * @property {'all'|'uncategorized'|number}                                       shownView     The folder view the table shows; not offered.
 * @property {(rows: Object[], view: 'uncategorized'|number) => Promise<unknown>} moveGalleries Moves the rows' galleries; the page reports the result.
 */

/**
 * Move to folder's menu content, shared by the selection bar and a gallery's
 * ⋮ menu: a search field, then Unfiled and the folder tree, indented. The
 * targets are read once, when the menu opens.
 *
 * @param {Object}                                 props
 * @param {ListingFolderFiling}                    props.filing
 * @param {(view: 'uncategorized'|number) => void} props.onChoose
 */
export function ListingMoveToFolderItems({ filing, onChoose }) {
	const [targets] = useState(() => filing.moveTargets());
	const [query, setQuery] = useState('');
	const shown = filterFolderTargets(targets, query, filing.shownView);

	return (
		<>
			<MenuSearch
				label={__('Search folders', 'modula-best-grid-gallery')}
				value={query}
				onChange={setQuery}
				emptyText={
					0 === shown.length
						? __('No folders match', 'modula-best-grid-gallery')
						: ''
				}
			/>
			{shown.map((target) => (
				<MenuItem
					key={String(target.view)}
					onSelect={() => onChoose(target.view)}
				>
					<span
						className="modula-content-page__move-target"
						style={{
							'--modula-content-page-folder-depth': String(
								target.depth
							),
						}}
					>
						{target.label}
					</span>
				</MenuItem>
			))}
		</>
	);
}
