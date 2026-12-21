/**
 * Above the Media Library grid (artboard 22): the header that names what is
 * open, the selection bar in select mode (it carries WordPress's select-mode
 * buttons too), and the message after a move. The sidebar owns the state;
 * this draws it.
 */

import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	AdminUiRoot,
	Button,
	CoverCard,
	CoverCardGrid,
	Menu,
	MenuItem,
	SearchField,
	SelectionBar,
	Tag,
	Toast,
} from './design-system';
import { hostSearchMessage } from './hostSlots';

/**
 * @typedef {import('./mediaLibraryHeaderModel').ContextHeader} ContextHeader
 * @typedef {import('./mediaLibraryHeaderModel').HeaderCrumb} HeaderCrumb
 * @typedef {{ view: 'uncategorized'|number, label: string, depth: number }} MoveTarget
 * @typedef {{ message: string, undo?: Function }} MoveToast
 * @typedef {import('./gridSelection').GridSelectionState} GridSelectionState
 */

const NO_TARGETS = [];
const NO_ACTIONS = [];

// An "Add to …" menu asks its host once the typing pauses this long (as the sidebar's section search).
const ADD_SEARCH_DELAY_MS = 300;

const NO_FIND = () => Promise.resolve(NO_TARGETS);

/**
 * @param {Object}        props
 * @param {HeaderCrumb[]} props.crumbs
 * @param {Function}      props.onOpenView Receives the media folder id.
 * @return {import('@wordpress/element').JSX.Element} Path, each folder above the current one a link.
 */
function Breadcrumb({ crumbs, onOpenView }) {
	const last = crumbs.length - 1;
	return (
		<nav
			className="wpchill-folders-context__path"
			aria-label={__('Breadcrumb', 'modula-best-grid-gallery')}
		>
			<ol>
				{crumbs.map((crumb, index) => {
					if (index === last) {
						return (
							<li key={index} aria-current="location">
								{crumb.label}
							</li>
						);
					}
					return (
						<li key={index}>
							{crumb.view === null ? (
								crumb.label
							) : (
								<Button
									variant="link"
									onClick={() => onOpenView(crumb.view)}
								>
									{crumb.label}
								</Button>
							)}
						</li>
					);
				})}
			</ol>
		</nav>
	);
}

/**
 * A host's action: a link to its address, or a button that opens one of
 * its rows (the page decides what that does).
 *
 * @param {Object}   props
 * @param {Object}   props.action       `{ label, url, open }`.
 * @param {Function} props.onHostAction Receives the action.
 * @return {import('@wordpress/element').JSX.Element} Link or button.
 */
function HostActionButton({ action, onHostAction }) {
	if (action.url) {
		return (
			<Button variant="secondary" href={action.url}>
				{action.label}
			</Button>
		);
	}
	return (
		<Button variant="secondary" onClick={() => onHostAction(action)}>
			{action.label}
		</Button>
	);
}

/**
 * @param {Object}      props
 * @param {Object|null} props.hostNote     `{ text, action }` from the host, or null.
 * @param {Function}    props.onHostAction
 * @return {import('@wordpress/element').JSX.Element} The host note at the header's end; an empty, hidden place without one.
 */
function HostNote({ hostNote, onHostAction }) {
	if (!hostNote) {
		return <div className="wpchill-folders-context__host-note" hidden />;
	}
	return (
		<div className="wpchill-folders-context__host-note">
			<p>{hostNote.text}</p>
			{hostNote.action ? (
				<HostActionButton
					action={hostNote.action}
					onHostAction={onHostAction}
				/>
			) : null}
		</div>
	);
}

/**
 * @param {Object}                 props
 * @param {ContextHeader}          props.header
 * @param {(view: number) => void} props.onOpenView
 * @param {Object}                 props.titleRef     Ref on the title, focused after a move.
 * @param {Object|null}            props.hostNote
 * @param {Function}               props.onHostAction
 * @return {import('@wordpress/element').JSX.Element} The header.
 */
function ContextHeaderSection({
	header,
	onOpenView,
	titleRef,
	hostNote,
	onHostAction,
}) {
	return (
		<section
			className="wpchill-folders-context__header"
			aria-label={__('Where you are', 'modula-best-grid-gallery')}
		>
			<Tag tone={header.tone}>{header.kind}</Tag>
			<div className="wpchill-folders-context__name">
				{header.crumbs.length > 0 ? (
					<Breadcrumb
						crumbs={header.crumbs}
						onOpenView={onOpenView}
					/>
				) : null}
				<div className="wpchill-folders-context__title-line">
					<h2
						ref={titleRef}
						tabIndex={-1}
						className="wpchill-folders-context__title"
					>
						{header.title}
					</h2>
					<span className="wpchill-folders-context__count">
						{header.count}
					</span>
				</div>
			</div>
			{header.note ? (
				<p className="wpchill-folders-context__note">{header.note}</p>
			) : null}
			{header.link ? (
				<Button
					variant="secondary"
					className="wpchill-folders-context__link"
					href={header.link.url}
				>
					{header.link.label}
				</Button>
			) : null}
			<HostNote hostNote={hostNote} onHostAction={onHostAction} />
		</section>
	);
}

/**
 * The host rows an "Add to …" menu searches for: asked once the typing
 * pauses, so a row past the section's listed ones can be reached. A late
 * answer for an older search is dropped.
 *
 * @param {string}   sectionId Host section id.
 * @param {string}   query     What is typed in the menu's search.
 * @param {Function} onFind    `(sectionId, query)` → Promise of rows; it reports its own errors and resolves [].
 * @return {{ query: string, rows: Array }|null} The last answer, or null before the first.
 */
function useFoundAddRows(sectionId, query, onFind) {
	const [found, setFound] = useState(null);
	const trimmed = query.trim();

	useEffect(() => {
		if (trimmed === '') {
			return undefined;
		}
		let current = true;
		const timer = window.setTimeout(() => {
			onFind(sectionId, trimmed).then((rows) => {
				if (current) {
					setFound({ query: trimmed, rows });
				}
			});
		}, ADD_SEARCH_DELAY_MS);
		return () => {
			current = false;
			window.clearTimeout(timer);
		};
	}, [sectionId, trimmed, onFind]);

	return found;
}

/**
 * @param {Object}   props
 * @param {Object}   props.target   `{ sectionId, label, rows: [{ rowId, label, depth }], searchLabel? }`;
 *                                  with `searchLabel` the menu has a search.
 * @param {Function} props.onAdd    Receives `(sectionId, rowId, rowLabel)`.
 * @param {Function} props.onFind   `(sectionId, query)` → Promise of rows, for a menu with a search.
 * @param {boolean}  props.disabled Nothing is selected yet.
 * @return {import('@wordpress/element').JSX.Element} "Add to …" menu button of one host section.
 */
function AddToHostMenu({ target, onAdd, onFind, disabled }) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	const found = useFoundAddRows(target.sectionId, query, onFind);
	const searching = query.trim() !== '';
	const rows = searching ? (found?.rows ?? NO_TARGETS) : target.rows;

	const onOpenChange = (next) => {
		setOpen(next);
		if (!next) {
			setQuery('');
		}
	};

	return (
		<Menu
			open={open}
			onOpenChange={onOpenChange}
			label={target.label}
			align="end"
			trigger={(triggerProps) => (
				<Button
					variant="secondary"
					{...triggerProps}
					disabled={disabled}
				>
					{target.label}
				</Button>
			)}
		>
			{target.searchLabel ? (
				<div className="wpchill-folders-context__target-search">
					<SearchField
						label={target.searchLabel}
						placeholder={target.searchLabel}
						value={query}
						onChange={setQuery}
						resultCount={null}
						// Home and End move the caret here, not the menu's focus.
						onKeyDown={(event) => {
							if (event.key === 'Home' || event.key === 'End') {
								event.stopPropagation();
							}
						}}
					/>
					<p
						className="wpchill-folders-context__target-search-count"
						role="status"
					>
						{searching && found
							? hostSearchMessage(found.rows.length)
							: ''}
					</p>
				</div>
			) : null}
			{rows.map((row) => (
				<MenuItem
					key={row.rowId}
					onSelect={() =>
						onAdd(target.sectionId, row.rowId, row.label)
					}
				>
					<span
						className="wpchill-folders-context__target"
						style={{ '--wpchill-folders-depth': row.depth }}
					>
						{row.label}
					</span>
				</MenuItem>
			))}
		</Menu>
	);
}

/**
 * @param {Object}   props
 * @param {string}   props.label        Accessible name of the list (the row's title).
 * @param {Array}    props.cards        `{ id, title, meta, image, url, open }`.
 * @param {Function} props.onHostAction Receives `{ open }` for a card that opens a host row.
 * @return {import('@wordpress/element').JSX.Element} The row's cards in place of the grid.
 */
function HostCards({ label, cards, onHostAction }) {
	return (
		<CoverCardGrid label={label} className="wpchill-folders-context__cards">
			{cards.map((card, index) => (
				<CoverCard
					key={card.id || index}
					title={card.title}
					meta={card.meta}
					image={card.image}
					href={card.open ? '' : card.url}
					onClick={
						card.open
							? () => onHostAction({ open: card.open })
							: undefined
					}
				/>
			))}
		</CoverCardGrid>
	);
}

/**
 * @param {Object}       props
 * @param {MoveTarget[]} props.targets
 * @param {Function}     props.onMove   Receives the target view.
 * @param {boolean}      props.disabled Nothing is selected yet.
 * @return {import('@wordpress/element').JSX.Element} Move to folder menu button.
 */
function MoveToFolderMenu({ targets, onMove, disabled }) {
	const [open, setOpen] = useState(false);
	const label = __('Move to folder', 'modula-best-grid-gallery');
	return (
		<Menu
			open={open}
			onOpenChange={setOpen}
			label={label}
			align="end"
			trigger={(triggerProps) => (
				<Button
					variant="secondary"
					{...triggerProps}
					disabled={disabled}
				>
					{label}
				</Button>
			)}
		>
			{targets.map((target) => (
				<MenuItem
					key={String(target.view)}
					onSelect={() => onMove(target.view)}
				>
					<span
						className="wpchill-folders-context__target"
						style={{ '--wpchill-folders-depth': target.depth }}
					>
						{target.label}
					</span>
				</MenuItem>
			))}
		</Menu>
	);
}

/**
 * @param {number} count Files selected.
 * @return {string} The selection bar's status.
 */
function selectionLabel(count) {
	if (count === 0) {
		return __('No files selected', 'modula-best-grid-gallery');
	}
	return sprintf(
		/* translators: %d: number of selected files. */
		_n('%d file selected', '%d files selected', count, 'modula-best-grid-gallery'),
		count
	);
}

/**
 * The bar shows for the whole of the grid's select mode, as WordPress's
 * select-mode buttons did, which it stands in for; and while files are
 * selected.
 *
 * @param {GridSelectionState|null} selection Grid selection, or null.
 * @return {boolean} Whether the selection bar shows.
 */
function showsSelectionBar(selection) {
	return selection?.selecting === true || (selection?.count ?? 0) > 0;
}

/**
 * @param {Object}                  props
 * @param {ContextHeader|null}      props.header              What is open; null draws no header.
 * @param {Function}                props.onOpenView          Opens a folder of the path (its id).
 * @param {GridSelectionState|null} props.selection           Grid selection; null where there is none (list mode).
 * @param {Function}                props.onSelectAll
 * @param {Function}                props.onCancelSelection
 * @param {Function}                [props.onSelectionAction] Runs one of WordPress's select-mode buttons (its id from `selection.actions`).
 * @param {MoveTarget[]}            props.moveTargets         Where Move to folder can send files.
 * @param {Function}                props.onMove              Moves the selected files (receives the target view).
 * @param {MoveToast|null}          props.toast               The message after a move, add or remove.
 * @param {Function}                props.onDismissToast
 * @param {Object|null}             [props.hostNote]          A host's note on the open media folder: `{ text, action }`.
 * @param {Function}                [props.onHostAction]      Runs a host action that opens a row (`{ open }`).
 * @param {Array}                   [props.addTargets]        Host sections that take files: `{ sectionId, label, rows, searchLabel? }`.
 * @param {Function}                [props.onAdd]             Adds the selected files: `(sectionId, rowId, rowLabel)`.
 * @param {Function}                [props.onFindAddRows]     `(sectionId, query)` → Promise of rows that take files, for a target with `searchLabel`.
 * @param {string}                  [props.removeLabel]       The open host row's remove action; '' for none.
 * @param {Function}                [props.onRemove]          Removes the selected files from the open host row.
 * @param {Array|null}              [props.cards]             The open host row's cards, shown in place of the grid.
 * @return {import('@wordpress/element').JSX.Element} Header, selection bar and message.
 */
export default function MediaLibraryContext({
	header,
	onOpenView,
	selection,
	onSelectAll,
	onCancelSelection,
	onSelectionAction = () => {},
	moveTargets,
	onMove,
	toast,
	onDismissToast,
	hostNote = null,
	onHostAction = () => {},
	addTargets = NO_TARGETS,
	onAdd = () => {},
	onFindAddRows = NO_FIND,
	removeLabel = '',
	onRemove = () => {},
	cards = null,
}) {
	const titleRef = useRef(null);
	const count = selection?.count ?? 0;
	const nothingSelected = count === 0;

	// The bar goes with the selection; keep focus on the page, as the artboard does.
	const thenFocusTitle =
		(action) =>
		(...args) => {
			action(...args);
			window.setTimeout(() => titleRef.current?.focus(), 0);
		};

	return (
		<AdminUiRoot className="wpchill-folders-context">
			{header ? (
				<ContextHeaderSection
					header={header}
					onOpenView={onOpenView}
					titleRef={titleRef}
					hostNote={hostNote}
					onHostAction={onHostAction}
				/>
			) : null}
			{header && Array.isArray(cards) ? (
				<HostCards
					label={header.title}
					cards={cards}
					onHostAction={onHostAction}
				/>
			) : null}
			{showsSelectionBar(selection) ? (
				<SelectionBar
					className="wpchill-folders-context__selection"
					label={selectionLabel(count)}
					onSelectAll={
						count < selection.loaded ? onSelectAll : undefined
					}
					onCancel={onCancelSelection}
				>
					<MoveToFolderMenu
						targets={moveTargets}
						onMove={thenFocusTitle(onMove)}
						disabled={nothingSelected}
					/>
					{addTargets.map((target) => (
						<AddToHostMenu
							key={target.sectionId}
							target={target}
							onAdd={thenFocusTitle(onAdd)}
							onFind={onFindAddRows}
							disabled={nothingSelected}
						/>
					))}
					{removeLabel ? (
						<Button
							variant="secondary"
							onClick={thenFocusTitle(onRemove)}
							disabled={nothingSelected}
						>
							{removeLabel}
						</Button>
					) : null}
					{(selection.actions ?? NO_ACTIONS).map((action) => (
						<Button
							key={action.id}
							variant="secondary"
							onClick={() => onSelectionAction(action.id)}
							disabled={nothingSelected}
						>
							{action.label}
						</Button>
					))}
				</SelectionBar>
			) : null}
			<Toast
				message={toast?.message ?? ''}
				tone={toast?.tone ?? 'success'}
				onDismiss={onDismissToast}
				action={
					toast?.undo
						? {
								label: __('Undo', 'modula-best-grid-gallery'),
								onClick: toast.undo,
							}
						: null
				}
			/>
		</AdminUiRoot>
	);
}
