/**
 * The Folders workspace's files: a grid of tiles or the list (an admin-ui
 * Table), each file with its select box, its star and a ⋮ menu (Rename,
 * Replace; unavailable, with the reason, for a file on storage). Tiles drag
 * onto the sidebar. The page owns the rows, the
 * selection and every request; this draws them.
 */
import { useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Menu, MenuItem, Table } from './design-system';
import { SidebarIcon } from './sidebarIcons';
import { fileOnStorageReason } from './fileOps';

/**
 * @typedef {Object} WorkspaceFileActions
 * @property {Function} onToggleSelected  `(id)`: a tile's select box.
 * @property {Function} onSelectionChange `(ids)`: the list's checkboxes.
 * @property {Function} onToggleFavorite  `(object)`.
 * @property {Function} onRename          `(object)`.
 * @property {Function} onReplace         `(object)`.
 * @property {Function} onDragStart       `(id, event)`: a tile leaves the grid.
 * @property {Function} onDragEnd         The tile's drag ended.
 */

/**
 * @param {Object} object Workspace object row.
 * @return {string} What the site owner calls the file.
 */
function fileName(object) {
	return (
		object.title ||
		sprintf(
			/* translators: %d: attachment id */
			__('Attachment #%d', 'modula-best-grid-gallery'),
			Number(object.object_id)
		)
	);
}

/**
 * @param {Object} object Workspace object row.
 * @return {string} Its type and, when known, where it is used: "image/jpeg · Used in 2 places".
 */
function fileMeta(object) {
	const usage = Number(object.usage_count) || 0;
	return [
		object.mime_type || '',
		usage > 0
			? sprintf(
					/* translators: %d: number of known places that use the file */
					_n(
						'Used in %d place',
						'Used in %d places',
						usage,
						'modula-best-grid-gallery'
					),
					usage
				)
			: '',
	]
		.filter(Boolean)
		.join(' · ');
}

/**
 * @param {Object} props
 * @param {Object} props.object
 * @return {import('@wordpress/element').JSX.Element} Thumbnail, or a file icon.
 */
function Thumb({ object }) {
	return object.thumbnail_url ? (
		<img src={object.thumbnail_url} alt="" draggable="false" />
	) : (
		<span className="wpchill-folders-workspace-file__icon">
			<SidebarIcon name="file" size={28} />
		</span>
	);
}

/**
 * @param {Object}   props
 * @param {string}   props.name
 * @param {boolean}  props.checked
 * @param {Function} props.onToggle
 * @return {import('@wordpress/element').JSX.Element} The tile's select box.
 */
function SelectBox({ name, checked, onToggle }) {
	return (
		<button
			type="button"
			role="checkbox"
			aria-checked={checked}
			/* translators: %s: file name */
			aria-label={sprintf(__('Select %s', 'modula-best-grid-gallery'), name)}
			className="wpchill-folders-workspace-file__check"
			onClick={onToggle}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
				<path d="M5 12.5l4.5 4.5L19 7.5" />
			</svg>
		</button>
	);
}

/**
 * @param {Object}   props
 * @param {string}   props.name
 * @param {boolean}  props.favorite
 * @param {boolean}  props.busy
 * @param {Function} props.onToggle
 * @return {import('@wordpress/element').JSX.Element} Star.
 */
function StarButton({ name, favorite, busy, onToggle }) {
	return (
		<button
			type="button"
			className="wpchill-folders-workspace-file__star"
			/* translators: %s: file name */
			aria-label={sprintf(__('Favorite %s', 'modula-best-grid-gallery'), name)}
			aria-pressed={favorite}
			disabled={busy}
			onClick={onToggle}
		>
			<svg
				viewBox="0 0 24 24"
				aria-hidden="true"
				focusable="false"
				fill={favorite ? 'currentColor' : 'none'}
			>
				<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />
			</svg>
		</button>
	);
}

/**
 * @param {Object}   props
 * @param {string}   props.name
 * @param {boolean}  props.open
 * @param {Function} props.onOpenChange
 * @param {Function} props.onRename
 * @param {Function} props.onReplace
 * @param {boolean}  props.onStorage    The file is on storage: Rename and Replace are unavailable, and say why (ticket 15).
 * @return {import('@wordpress/element').JSX.Element} The file's ⋮ menu.
 */
function FileMenu({
	name,
	open,
	onOpenChange,
	onRename,
	onReplace,
	onStorage,
}) {
	const unavailable = onStorage ? fileOnStorageReason() : undefined;
	/* translators: %s: file name */
	const label = sprintf(__('Actions for %s', 'modula-best-grid-gallery'), name);
	return (
		<Menu
			open={open}
			onOpenChange={onOpenChange}
			label={label}
			align="end"
			trigger={(popoverProps) => (
				<button
					type="button"
					className="wpchill-folders-workspace-file__menu"
					aria-label={label}
					{...popoverProps}
				>
					<SidebarIcon name="more" />
				</button>
			)}
		>
			<MenuItem
				onSelect={onRename}
				disabled={onStorage}
				description={unavailable}
			>
				{__('Rename', 'modula-best-grid-gallery')}
			</MenuItem>
			<MenuItem
				onSelect={onReplace}
				disabled={onStorage}
				description={unavailable}
			>
				{__('Replace', 'modula-best-grid-gallery')}
			</MenuItem>
		</Menu>
	);
}

/**
 * @param {Object}               props
 * @param {Array}                props.objects     Workspace object rows.
 * @param {'grid'|'list'}        props.viewMode
 * @param {number[]}             props.selectedIds
 * @param {number}               props.busyId      File whose star is saving.
 * @param {boolean}              [props.readOnly]  No selection, star or menu (a duplicate group).
 * @param {string}               props.label       Names the list.
 * @param {WorkspaceFileActions} props.actions
 * @return {import('@wordpress/element').JSX.Element} Files.
 */
export default function WorkspaceFiles({
	objects,
	viewMode,
	selectedIds,
	busyId,
	readOnly = false,
	label,
	actions,
}) {
	const [menuFileId, setMenuFileId] = useState(0);

	const controls = (object) => {
		const id = Number(object.object_id);
		const name = fileName(object);
		return (
			<>
				<StarButton
					name={name}
					favorite={Boolean(object.is_favorite)}
					busy={busyId === id}
					onToggle={() => actions.onToggleFavorite(object)}
				/>
				<FileMenu
					name={name}
					open={menuFileId === id}
					onOpenChange={(open) => setMenuFileId(open ? id : 0)}
					onRename={() => actions.onRename(object)}
					onReplace={() => actions.onReplace(object)}
					onStorage={object.on_storage === true}
				/>
			</>
		);
	};

	if (viewMode === 'list') {
		return (
			<Table
				label={label}
				rows={objects}
				getRowId={(object) => Number(object.object_id)}
				selection={
					readOnly
						? undefined
						: {
								selectedIds,
								onChange: actions.onSelectionChange,
								selectAllLabel: __(
									'Select all files',
									'modula-best-grid-gallery'
								),
								rowLabel: (object) =>
									sprintf(
										/* translators: %s: file name */
										__('Select %s', 'modula-best-grid-gallery'),
										fileName(object)
									),
							}
				}
				columns={[
					{
						id: 'name',
						label: __('Name', 'modula-best-grid-gallery'),
						render: (object) => (
							<span className="wpchill-folders-workspace-list__name">
								<span className="wpchill-folders-workspace-list__thumb">
									<Thumb object={object} />
								</span>
								{fileName(object)}
							</span>
						),
					},
					{
						id: 'type',
						label: __('Type', 'modula-best-grid-gallery'),
						width: '160px',
						render: fileMeta,
					},
					...(readOnly
						? []
						: [
								{
									id: 'actions',
									label: (
										<span className="screen-reader-text">
											{__('Actions', 'modula-best-grid-gallery')}
										</span>
									),
									width: '96px',
									render: (object) => (
										<span className="wpchill-folders-workspace-list__actions">
											{controls(object)}
										</span>
									),
								},
							]),
				]}
			/>
		);
	}

	return (
		<ul className="wpchill-folders-workspace-grid" aria-label={label}>
			{objects.map((object) => {
				const id = Number(object.object_id);
				const name = fileName(object);
				const selected = selectedIds.includes(id);
				return (
					<li
						key={`${object.object_type}-${id}`}
						className={[
							'wpchill-folders-workspace-file',
							selected ? 'is-selected' : '',
							object.is_favorite ? 'is-starred' : '',
						]
							.filter(Boolean)
							.join(' ')}
						draggable={!readOnly}
						onDragStart={
							readOnly
								? undefined
								: (event) => actions.onDragStart(id, event)
						}
						onDragEnd={readOnly ? undefined : actions.onDragEnd}
					>
						<div className="wpchill-folders-workspace-file__media">
							<Thumb object={object} />
							{readOnly ? null : (
								<>
									<SelectBox
										name={name}
										checked={selected}
										onToggle={() =>
											actions.onToggleSelected(id)
										}
									/>
									<span className="wpchill-folders-workspace-file__controls">
										{controls(object)}
									</span>
								</>
							)}
						</div>
						<span className="wpchill-folders-workspace-file__name">
							{name}
						</span>
						{fileMeta(object) ? (
							<span className="wpchill-folders-workspace-file__meta">
								{fileMeta(object)}
							</span>
						) : null}
					</li>
				);
			})}
		</ul>
	);
}
