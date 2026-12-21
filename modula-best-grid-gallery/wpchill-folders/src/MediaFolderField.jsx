/**
 * The media folder field in attachment details, drawn as an admin-ui menu
 * select over the select `Attachment_Location` prints. The native select
 * stays in the form, hidden, so WordPress saves it as before.
 *
 * The server's options are as old as the attachment model. When a sidebar on
 * the page has loaded the folder tree, the select's folder options follow that
 * tree instead, so a folder created, renamed, moved or deleted since shows
 * without a reload.
 */

import { createRoot, useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { AdminUiRoot, MenuSelect } from './design-system';
import { folderOptionsFromTree } from './mediaFolderLocation';
import {
	announceLocationSaved,
	currentMediaFolderTree,
	subscribeMediaFolderTree,
} from './mediaFolderTreeChannel';

const LOCATION_SELECT = 'select.wpchill-folders-location';
const ENHANCED = 'wpchillFoldersMenuSelect';
const COMPAT_EXTENDED = 'wpchillFoldersLocationField';
const COMPAT_CLEANUP = 'wpchillFoldersLocationCleanup';
const COMPAT_LOCATION_SAVING = 'wpchillFoldersLocationSaving';

/**
 * The select's options as menu select options. The server indents nested
 * folders with leading spaces for the native select; `data-depth` carries the
 * level instead.
 *
 * @param {HTMLSelectElement} select Location select.
 * @return {Array<{ value: string, label: string, depth: number }>} Options.
 */
function locationOptionsFromSelect(select) {
	return [...select.options].map((option) => ({
		value: option.value,
		label: option.textContent.trim(),
		depth: Number(option.dataset.depth) || 0,
	}));
}

/**
 * @param {Document}                                        doc    Select's document.
 * @param {{ value: string, label: string, depth: number }} folder Folder option.
 * @return {HTMLOptionElement} Option as `Attachment_Location` prints it, unindented.
 */
function folderOptionElement(doc, folder) {
	const option = doc.createElement('option');
	option.value = folder.value;
	option.textContent = folder.label;
	option.dataset.depth = String(folder.depth);
	return option;
}

/**
 * Rebuilds the select's folder options from the page's folder tree, keeping
 * the server's Unfiled option and the attachment's value. WordPress posts the
 * whole compat form on any field's change, so the value must never fall to
 * another option: a folder the tree does not list (deleted since, or newer
 * than the tree) keeps its server option, after the tree's. No `change` is
 * fired; nothing is saved.
 *
 * @param {HTMLSelectElement} select Location select.
 * @param {Array|null}        tree   Page folder tree; null leaves the select as is.
 */
function syncSelectWithTree(select, tree) {
	if (!Array.isArray(tree)) {
		return;
	}
	const value = select.value;
	const serverOptions = [...select.options];
	const folders = folderOptionsFromTree(tree);
	const listed = value === '' || folders.some((f) => f.value === value);
	const unfiled = serverOptions.filter((option) => option.value === '');
	const unlisted = listed
		? []
		: serverOptions.filter((option) => option.value === value);
	const options = [
		...unfiled,
		...folders.map((folder) =>
			folderOptionElement(select.ownerDocument, folder)
		),
		...unlisted,
	];
	// The option drawn as selected is the attachment's folder (locationEdited).
	options.forEach((option) => {
		option.defaultSelected = option.value === value;
	});
	select.replaceChildren(...options);
	select.value = value;
}

/**
 * @param {HTMLSelectElement} select Location select.
 * @return {boolean} Whether its value differs from the folder it was drawn with.
 */
function locationEdited(select) {
	const drawn = [...select.options].find((option) => option.defaultSelected);
	return select.value !== (drawn ? drawn.value : '');
}

/**
 * Sets the native select and fires the `change` WordPress saves compat
 * fields on (AttachmentCompat listens for it on its form).
 *
 * @param {HTMLSelectElement} select Location select.
 * @param {string}            value  Chosen option value.
 */
function commitLocation(select, value) {
	select.value = value;
	select.dispatchEvent(
		new select.ownerDocument.defaultView.Event('change', { bubbles: true })
	);
}

/**
 * @param {Object}            props
 * @param {HTMLSelectElement} props.select Native select that WordPress saves.
 */
function LocationMenuSelect({ select }) {
	const [value, setValue] = useState(select.value);
	const [options, setOptions] = useState(() =>
		locationOptionsFromSelect(select)
	);

	// The sidebar reloads the tree after each folder change on the page.
	useEffect(
		() =>
			subscribeMediaFolderTree((tree) => {
				syncSelectWithTree(select, tree);
				setOptions(locationOptionsFromSelect(select));
			}),
		[select]
	);

	const choose = (next) => {
		if (next === value) {
			return;
		}
		commitLocation(select, next);
		setValue(next);
	};

	return (
		<AdminUiRoot className="wpchill-folders-location-field">
			<MenuSelect
				label={__('Media folder', 'modula-best-grid-gallery')}
				options={options}
				value={value}
				onChange={choose}
			/>
		</AdminUiRoot>
	);
}

/**
 * @param {HTMLSelectElement} select Location select.
 * @return {Function} Restores the native select.
 */
function enhanceLocationSelect(select) {
	syncSelectWithTree(select, currentMediaFolderTree());
	const host = select.ownerDocument.createElement('div');
	select.after(host);
	select.hidden = true;
	select.dataset[ENHANCED] = '1';
	const root = createRoot(host);
	root.render(<LocationMenuSelect select={select} />);

	return () => {
		root.unmount();
		host.remove();
		select.hidden = false;
		delete select.dataset[ENHANCED];
	};
}

/**
 * Draws every media folder field under `container` as a menu select.
 *
 * @param {Element} container Compat form or page.
 * @return {Function} Cleanup: unmounts the menu selects.
 */
export function enhanceLocationFields(container) {
	const cleanups = [...container.querySelectorAll(LOCATION_SELECT)]
		.filter((select) => !select.dataset[ENHANCED])
		.map(enhanceLocationSelect);

	return () => cleanups.forEach((cleanup) => cleanup());
}

/**
 * Wraps the compat view's save so a save that changes the media folder is
 * announced once it is done: `saveCompat` updates the model (and the fields)
 * first, then `postSave` runs, whether the save worked or not.
 *
 * @param {Object} prototype `AttachmentCompat.prototype`.
 */
function announceSavedLocations(prototype) {
	const { save, postSave } = prototype;
	if (typeof save !== 'function' || typeof postSave !== 'function') {
		return;
	}

	prototype.save = function (...args) {
		this[COMPAT_LOCATION_SAVING] = [
			...this.el.querySelectorAll(LOCATION_SELECT),
		].some(locationEdited);
		return save.apply(this, args);
	};
	prototype.postSave = function (...args) {
		const result = postSave.apply(this, args);
		if (this[COMPAT_LOCATION_SAVING]) {
			this[COMPAT_LOCATION_SAVING] = false;
			announceLocationSaved();
		}
		return result;
	};
}

/**
 * Wraps `wp.media.view.AttachmentCompat` so attachment details draw the media
 * folder field as a menu select on every render (WordPress re-renders the
 * compat fields after each save) and unmount it when the view goes, and
 * announce each saved folder change (the sidebar's counts follow).
 *
 * @param {Object} media `wp.media`.
 */
export function extendAttachmentCompat(media) {
	const Compat = media?.view?.AttachmentCompat;
	if (typeof Compat !== 'function' || Compat.prototype[COMPAT_EXTENDED]) {
		return;
	}
	const { render, remove } = Compat.prototype;
	announceSavedLocations(Compat.prototype);

	Compat.prototype.render = function (...args) {
		this[COMPAT_CLEANUP]?.();
		const result = render.apply(this, args);
		this[COMPAT_CLEANUP] = enhanceLocationFields(this.el);
		return result;
	};
	Compat.prototype.remove = function (...args) {
		this[COMPAT_CLEANUP]?.();
		this[COMPAT_CLEANUP] = null;
		return remove.apply(this, args);
	};
	Compat.prototype[COMPAT_EXTENDED] = true;
}
