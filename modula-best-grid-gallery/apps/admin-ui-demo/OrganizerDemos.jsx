// Organizer sidebar demos (folders-admin-ui ticket 02): the tree, the
// section heading and the selection bar, after artboard 22. Sample data
// only; nothing is saved.
import { useState } from '@wordpress/element';
import {
	Button,
	CoverCard,
	CoverCardGrid,
	Menu,
	MenuGroup,
	MenuItem,
	MenuSelect,
	MenuSwatch,
	MenuSwatchRow,
	SectionHeading,
	SelectionBar,
	Tag,
	Tree,
} from 'admin-ui';
import { DemoState, DemoStates } from './demoSections';

// The artboard's 24px line icons.
const ICON_PATHS = {
	all: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4',
	unfiled: 'M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5',
	folder: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z',
	gallery: 'M4 5h16v14H4zM8 10a1 1 0 100-2 1 1 0 000 2zM20 15l-5-5-9 9',
	album: 'M8 8h12v11H8zM5 16V5h12',
};

// The media folder palette, as the library's row menus offer it.
const FOLDER_COLORS = [
	{ color: '#d63638', label: 'Red' },
	{ color: '#e26f56', label: 'Orange' },
	{ color: '#dba617', label: 'Yellow' },
	{ color: '#00a32a', label: 'Green' },
	{ color: '#2271b1', label: 'Blue' },
	{ color: '#3858e9', label: 'Indigo' },
	{ color: '#9b51e0', label: 'Purple' },
	{ color: '#787c82', label: 'Gray' },
];

function LineIcon({ name }) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.7"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d={ICON_PATHS[name]} />
		</svg>
	);
}

function BoundMark({ label }) {
	return (
		<svg
			role="img"
			aria-label={label}
			width="14"
			height="14"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
		</svg>
	);
}

const LIBRARY_ROWS = [
	{
		id: 'all',
		label: 'All files',
		count: 128,
		icon: <LineIcon name="all" />,
	},
	{
		id: 'unfiled',
		label: 'Unfiled',
		count: 17,
		icon: <LineIcon name="unfiled" />,
	},
];

const FOLDERS = [
	{
		id: 'f:1',
		label: 'Weddings',
		count: 42,
		children: [
			{ id: 'f:2', label: 'Ceremony', count: 18 },
			{
				id: 'f:3',
				label: 'Reception',
				count: 24,
				children: [{ id: 'f:4', label: 'First dance', count: 6 }],
			},
		],
	},
	{ id: 'f:5', label: 'Landscapes', count: 31 },
	{ id: 'f:6', label: 'Client proofing', count: 0 },
];

const GALLERIES = [
	{ id: 'g:89', label: 'Spring ’26 shoot', count: 24 },
	{
		id: 'g:91',
		label: 'Weddings — highlights',
		count: 42,
		mark: <BoundMark label="Follows folder Weddings" />,
	},
];

/**
 * Folder rows with their icon, recursively.
 *
 * @param {Array} folders
 * @return {Array} Tree items.
 */
function withFolderIcons(folders) {
	return folders.map((folder) => ({
		...folder,
		icon: folder.color ? (
			<span style={{ display: 'flex', color: folder.color }}>
				<LineIcon name="folder" />
			</span>
		) : (
			<LineIcon name="folder" />
		),
		children: folder.children
			? withFolderIcons(folder.children)
			: undefined,
	}));
}

function withIcon(rows, name) {
	return rows.map((row) => ({ ...row, icon: <LineIcon name={name} /> }));
}

/**
 * Renames, adds or removes one folder in a nested list.
 *
 * @param {Array}    folders
 * @param {string}   id
 * @param {Function} change  Receives the folder; returns its replacement, or null to remove it.
 * @return {Array} The new list.
 */
function changeFolder(folders, id, change) {
	return folders.flatMap((folder) => {
		if (folder.id === id) {
			const next = change(folder);
			return next ? [next] : [];
		}

		return folder.children
			? [
					{
						...folder,
						children: changeFolder(folder.children, id, change),
					},
				]
			: [folder];
	});
}

// A drag source standing in for files from the grid.
function SampleFile() {
	return (
		<span
			className="modula-admin-demo__drag-file"
			draggable="true"
			onDragStart={(event) => {
				event.dataTransfer.setData('text/plain', 'demo-file');
				event.dataTransfer.effectAllowed = 'copyMove';
			}}
		>
			Drag me: 3 files
		</span>
	);
}

const isFileDrag = (dataTransfer) =>
	Array.from(dataTransfer?.types ?? []).includes('text/plain');

/**
 * The Media Library sidebar, interactive: sections open and close, rows are
 * chosen, folders rename (row menu → Rename), get a new subfolder, take a
 * colour from the menu's swatch row, reorder and nest by drag, and take the
 * sample file; galleries take it too.
 */
export function OrganizerSidebarDemo() {
	const [current, setCurrent] = useState('all');
	const [expanded, setExpanded] = useState(['f:1']);
	const [folders, setFolders] = useState(FOLDERS);
	const [open, setOpen] = useState({
		folders: true,
		galleries: true,
		albums: false,
	});
	const [editingId, setEditingId] = useState(null);
	const [menuId, setMenuId] = useState(null);
	const [draggedFolder, setDraggedFolder] = useState(null);
	const [lastDrop, setLastDrop] = useState('Nothing dropped yet');
	const [nextId, setNextId] = useState(100);

	const onExpandedChange = (id, isOpen) =>
		setExpanded((ids) =>
			isOpen ? [...ids, id] : ids.filter((other) => other !== id)
		);

	const addSubfolder = (parent) => {
		const id = `f:${nextId}`;
		setNextId(nextId + 1);
		setFolders(
			changeFolder(folders, parent.id, (folder) => ({
				...folder,
				children: [
					...(folder.children ?? []),
					{ id, label: 'New folder', count: 0, isNew: true },
				],
			}))
		);
		setExpanded((ids) => [...ids, parent.id]);
		setEditingId(id);
	};

	const folderMenu = (item, triggerProps) => (
		<Menu
			open={menuId === item.id}
			onOpenChange={(isOpen) => setMenuId(isOpen ? item.id : null)}
			label={`Actions for ${item.label}`}
			align="end"
			trigger={(props) => (
				<button
					type="button"
					className="modula-admin-demo__row-menu"
					aria-label={`Actions for ${item.label}`}
					{...props}
					{...triggerProps}
				>
					⋮
				</button>
			)}
		>
			<MenuGroup>
				<MenuItem onSelect={() => addSubfolder(item)}>
					New subfolder
				</MenuItem>
				<MenuItem onSelect={() => setEditingId(item.id)}>
					Rename
				</MenuItem>
			</MenuGroup>
			<MenuGroup label="Color">
				<MenuSwatchRow>
					{[
						...FOLDER_COLORS,
						{ color: '', label: 'Default color' },
					].map(({ color, label }) => (
						<MenuSwatch
							key={label}
							color={color}
							label={label}
							checked={(item.color ?? '') === color}
							onSelect={() =>
								setFolders(
									changeFolder(
										folders,
										item.id,
										(folder) => ({ ...folder, color })
									)
								)
							}
						/>
					))}
				</MenuSwatchRow>
			</MenuGroup>
			<MenuGroup>
				<MenuItem
					destructive
					onSelect={() =>
						setFolders(changeFolder(folders, item.id, () => null))
					}
				>
					Delete
				</MenuItem>
			</MenuGroup>
		</Menu>
	);

	// Files land inside folders and galleries; a dragged folder reorders or
	// nests among folders only, and never into itself.
	const folderDropPositions = (item, dataTransfer) => {
		if (draggedFolder) {
			return draggedFolder === item.id
				? []
				: ['before', 'inside', 'after'];
		}

		return isFileDrag(dataTransfer) ? ['inside'] : [];
	};

	const report = (item, position) =>
		setLastDrop(
			draggedFolder
				? `Folder dropped ${position} “${item.label}”`
				: `3 files dropped on “${item.label}”`
		);

	const sectionTree = (key, label, items, props = {}) =>
		open[key] ? (
			<Tree
				label={label}
				items={items}
				currentId={current}
				onSelect={(item) => setCurrent(item.id)}
				expandedIds={expanded}
				onExpandedChange={onExpandedChange}
				{...props}
			/>
		) : null;

	return (
		<div className="modula-admin-demo__organizer">
			<aside
				className="modula-admin-demo__sidebar"
				aria-label="Folders, galleries and albums"
			>
				<Tree
					label="Library"
					items={LIBRARY_ROWS}
					currentId={current}
					onSelect={(item) => setCurrent(item.id)}
					getDropPositions={(item, dataTransfer) =>
						'unfiled' === item.id && isFileDrag(dataTransfer)
							? ['inside']
							: []
					}
					onDrop={report}
				/>
				<SectionHeading
					label="Folders"
					count={6}
					open={open.folders}
					onToggle={(isOpen) => setOpen({ ...open, folders: isOpen })}
				/>
				{sectionTree('folders', 'Folders', withFolderIcons(folders), {
					renderActions: folderMenu,
					editingId,
					editLabel: 'Folder name',
					onEditCommit: (item, name) => {
						setFolders(
							changeFolder(folders, item.id, (folder) => ({
								...folder,
								label: name,
								isNew: false,
							}))
						);
						setEditingId(null);
					},
					onEditCancel: (item) => {
						if (item.isNew) {
							setFolders(
								changeFolder(folders, item.id, () => null)
							);
						}
						setEditingId(null);
					},
					canDrag: () => true,
					onDragStart: (item, event) => {
						event.dataTransfer.setData(
							'text/x-demo-folder',
							item.id
						);
						setDraggedFolder(item.id);
					},
					onDragEnd: () => setDraggedFolder(null),
					getDropPositions: folderDropPositions,
					onDrop: report,
				})}
				<SectionHeading
					label="Galleries"
					count={GALLERIES.length}
					tag="Modula"
					open={open.galleries}
					onToggle={(isOpen) =>
						setOpen({ ...open, galleries: isOpen })
					}
				/>
				{sectionTree(
					'galleries',
					'Galleries',
					withIcon(GALLERIES, 'gallery'),
					{
						getDropPositions: (item, dataTransfer) =>
							!draggedFolder && isFileDrag(dataTransfer)
								? ['inside']
								: [],
						onDrop: report,
					}
				)}
				<SectionHeading
					label="Albums"
					count={0}
					tag="Modula"
					plan="PRO"
					open={open.albums}
					onToggle={(isOpen) => setOpen({ ...open, albums: isOpen })}
				/>
				{open.albums ? (
					<p className="modula-admin-demo__locked-note">
						Albums come with Modula PRO.
					</p>
				) : null}
			</aside>
			<div className="modula-admin-demo__organizer-side">
				<SampleFile />
				<p role="status">{lastDrop}</p>
				<p>Current row: {current}</p>
			</div>
		</div>
	);
}

const LONG_ROWS = [
	{
		id: 'long-1',
		label: 'Client proofing — Amelia and Jonathan’s wedding at Lake Como, second shooter selects',
		count: 1284,
		icon: <LineIcon name="folder" />,
		mark: <BoundMark label="Bound to gallery Lake Como" />,
	},
	{
		id: 'long-2',
		label: 'Untitled folder',
		count: 0,
		icon: <LineIcon name="folder" />,
	},
];

/**
 * A chain of `depth` folders, each inside the one before.
 *
 * @param {number} depth
 * @param {number} [level]
 * @return {Array} Tree items.
 */
function nestedFolders(depth, level = 1) {
	return [
		{
			id: `deep-${level}`,
			label: `Level ${level}`,
			count: depth - level + 1,
			icon: <LineIcon name="folder" />,
			children:
				level < depth ? nestedFolders(depth, level + 1) : undefined,
		},
	];
}

const DEEP_IDS = Array.from({ length: 7 }, (_, index) => `deep-${index + 1}`);

export function TreeStates() {
	const [deepCurrent, setDeepCurrent] = useState('deep-7');

	return (
		<DemoStates>
			<DemoState label="Empty (the page shows its own message)">
				<div className="modula-admin-demo__tree-frame">
					<Tree
						label="Empty folders"
						items={[]}
						onSelect={() => {}}
					/>
					<p className="modula-admin-demo__empty">No folders yet</p>
				</div>
			</DemoState>
			<DemoState label="Long labels end in an ellipsis; mark and count stay">
				<div className="modula-admin-demo__tree-frame">
					<Tree
						label="Long labels"
						items={LONG_ROWS}
						currentId="long-1"
						onSelect={() => {}}
					/>
				</div>
			</DemoState>
			<DemoState label="Deep nesting (seven levels)">
				<div className="modula-admin-demo__tree-frame">
					<Tree
						label="Deep folders"
						items={nestedFolders(7)}
						currentId={deepCurrent}
						onSelect={(item) => setDeepCurrent(item.id)}
						expandedIds={DEEP_IDS}
					/>
				</div>
			</DemoState>
			<DemoState label="Drop-ready rows during a drag (set by the page)">
				<div className="modula-admin-demo__tree-frame">
					<Tree
						label="Drop-ready rows"
						items={[
							{
								id: 'r1',
								label: 'Weddings',
								count: 42,
								icon: <LineIcon name="folder" />,
								dropReady: true,
							},
							{
								id: 'r2',
								label: 'Spring ’26 shoot (adds: dashed)',
								count: 24,
								icon: <LineIcon name="gallery" />,
								dropReady: true,
								dropEffect: 'copy',
							},
							{
								id: 'r3',
								label: 'Album (takes no files)',
								count: 3,
								icon: <LineIcon name="album" />,
							},
						]}
						onSelect={() => {}}
					/>
				</div>
			</DemoState>
		</DemoStates>
	);
}

export function SectionHeadingStates() {
	const [open, setOpen] = useState(true);

	return (
		<DemoStates>
			<DemoState label="Open, with a count (interactive)">
				<div className="modula-admin-demo__tree-frame">
					<SectionHeading
						label="Folders"
						count={6}
						open={open}
						onToggle={setOpen}
					/>
				</div>
			</DemoState>
			<DemoState label="Closed, tagged by its supplier">
				<div className="modula-admin-demo__tree-frame">
					<SectionHeading
						label="Galleries"
						count={12}
						tag="Modula"
						open={false}
						onToggle={() => {}}
					/>
				</div>
			</DemoState>
			<DemoState label="Locked (Lite): tag and PRO pill">
				<div className="modula-admin-demo__tree-frame">
					<SectionHeading
						label="Albums"
						count={0}
						tag="Modula"
						plan="PRO"
						open={false}
						onToggle={() => {}}
					/>
				</div>
			</DemoState>
			<DemoState label="Focus" forceFocus>
				<div className="modula-admin-demo__tree-frame">
					<SectionHeading
						label="Folders"
						count={6}
						open
						onToggle={() => {}}
					/>
				</div>
			</DemoState>
		</DemoStates>
	);
}

export function SelectionBarStates() {
	const [count, setCount] = useState(3);
	const total = 24;
	const label = (selected) =>
		`${selected} ${1 === selected ? 'file' : 'files'} selected`;

	return (
		<DemoStates>
			<DemoState label="Some selected, in a gallery (interactive)">
				<div className="modula-admin-demo__bar-frame">
					{count > 0 ? (
						<SelectionBar
							label={label(count)}
							onSelectAll={
								count < total
									? () => setCount(total)
									: undefined
							}
							onCancel={() => setCount(0)}
						>
							<Button>Move to folder</Button>
							<Button variant="primary">Add to gallery</Button>
							<Button>Remove from gallery</Button>
						</SelectionBar>
					) : (
						<Button onClick={() => setCount(3)}>
							Select 3 files
						</Button>
					)}
				</div>
			</DemoState>
			<DemoState label="Everything selected: no Select all">
				<div className="modula-admin-demo__bar-frame">
					<SelectionBar label={label(total)} onCancel={() => {}}>
						<Button>Move to folder</Button>
					</SelectionBar>
				</div>
			</DemoState>
			<DemoState label="One selected, no actions">
				<div className="modula-admin-demo__bar-frame">
					<SelectionBar
						label={label(1)}
						onSelectAll={() => {}}
						onCancel={() => {}}
					/>
				</div>
			</DemoState>
		</DemoStates>
	);
}

export function TagStates() {
	return (
		<DemoStates>
			<DemoState label="Library (outline)">
				<Tag>Library</Tag>
			</DemoState>
			<DemoState label="Folder (subtle)">
				<Tag tone="subtle">Folder</Tag>
			</DemoState>
			<DemoState label="Gallery (solid)">
				<Tag tone="solid">Gallery</Tag>
			</DemoState>
			<DemoState label="Album (strong)">
				<Tag tone="strong">Album</Tag>
			</DemoState>
		</DemoStates>
	);
}

export function CoverCardStates() {
	return (
		<DemoStates>
			<DemoState label="Cards of an album (buttons; one without a cover)">
				<div style={{ width: '100%' }}>
					<CoverCardGrid label="In this album">
						<CoverCard
							title="Lake Como"
							meta="18 images · hand-picked"
							kind="Gallery"
							image="https://picsum.photos/seed/como/460/345"
							onClick={() => {}}
						/>
						<CoverCard
							title="Weddings 2026"
							meta="3 galleries"
							kind="Album"
							tone="strong"
							onClick={() => {}}
						/>
					</CoverCardGrid>
				</div>
			</DemoState>
		</DemoStates>
	);
}

const FOLDER_OPTIONS = [
	{ value: '', label: 'Unfiled' },
	{ value: '4', label: 'Holidays' },
	{ value: '7', label: 'Beach', depth: 1 },
	{ value: '9', label: 'Snorkelling', depth: 2 },
	{ value: '12', label: 'Products' },
];

export function MenuSelectStates() {
	const [folder, setFolder] = useState('7');

	return (
		<DemoStates>
			<DemoState label="Media folder (open it)">
				<MenuSelect
					label="Media folder"
					options={FOLDER_OPTIONS}
					value={folder}
					onChange={setFolder}
				/>
			</DemoState>
			<DemoState label="Disabled">
				<MenuSelect
					label="Media folder"
					options={FOLDER_OPTIONS}
					value=""
					onChange={() => {}}
					disabled
				/>
			</DemoState>
		</DemoStates>
	);
}
