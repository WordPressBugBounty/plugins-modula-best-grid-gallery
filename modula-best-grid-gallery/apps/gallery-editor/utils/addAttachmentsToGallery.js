/**
 * The one way Media Library attachments join the open gallery from the
 * editor: the Add media dialog (Upload files, Media library) and
 * `useGalleryEditorChanges().addAttachments` (Pro's folder and ZIP imports)
 * both call it.
 *
 * An ordinary gallery takes them as an unsaved change (ADR 0059). An
 * `itemsAdd` entry may take the add instead (paid-code-to-pro 26, the bound
 * gallery's bind target): it answers with the files the gallery has now,
 * and those not on the canvas yet join it at the end. A file the entry does
 * not name never reaches the canvas, so the save cannot store a row for it.
 */
import { __ } from '@wordpress/i18n';
import { listEditorSlot } from '../platform/editorSlotsRegistry';
import {
	getBoundGallerySummaryFromEditor,
	resolveBoundGalleryAddPolicy,
} from './boundGalleryChromePolicy';
import { addAttachmentsToPreviewCatalog } from './galleryItemRowsCommit';

/**
 * @typedef {(notice: { message: string, tone: 'success'|'error' }) => void} NotifyAdd
 */

/**
 * What an `itemsAdd` entry is asked with.
 *
 * @typedef {Object} ItemsAddContext
 * @property {Record<string, unknown>} editor        The editor config.
 * @property {number}                  galleryId     The open gallery.
 * @property {number[]}                attachmentIds The files to add.
 * @property {boolean}                 newFiles      The editor created these files for this add (an upload or an import).
 * @property {NotifyAdd|undefined}     notify        Shows what the entry has to say.
 */

/**
 * @param {import('@reduxjs/toolkit').Store} store         Preview store.
 * @param {number[]}                         attachmentIds Files the entry answered with.
 * @return {number[]} Those that have no tile on the canvas yet.
 */
function filesNotOnCanvas(store, attachmentIds) {
	const onCanvas = new Set(
		(store.getState()?.items?.items ?? []).map((row) => String(row?.id))
	);
	return attachmentIds.filter((id) => !onCanvas.has(String(id)));
}

/**
 * @param {ItemsAddContext} ctx
 * @return {Object|undefined} The first `itemsAdd` entry that takes this add.
 */
function findItemsAddEntry(ctx) {
	return listEditorSlot('itemsAdd').find((entry) => entry.handles(ctx));
}

/**
 * @param {unknown} answer What an entry's `add()` resolved with.
 * @return {number[]} Its attachment ids. Throws on an answer of another shape.
 */
function answeredAttachmentIds(answer) {
	const ids = /** @type {any} */ (answer)?.attachmentIds;
	if (!Array.isArray(ids)) {
		throw new Error(
			__(
				'The files could not be added. Try again.',
				'modula-best-grid-gallery'
			)
		);
	}
	return ids;
}

/**
 * @param {Object}                           args
 * @param {Record<string, unknown>}          args.editor          The editor config (`boundGallery` is read from it).
 * @param {import('@reduxjs/toolkit').Store} args.store           The preview store.
 * @param {number}                           args.galleryId
 * @param {number[]}                         args.attachmentIds
 * @param {'start'|'end'}                    args.position        Where an ordinary gallery puts them.
 * @param {Object}                           args.layout          The working tile layout.
 * @param {Function}                         args.commitItemsStep Records the history step.
 * @param {(count: number) => void}          [args.onUnavailable] Files the gallery cannot show.
 * @param {boolean}                          [args.newFiles]      The editor created these files for this add (an upload or an import), so a bound gallery files them with no question.
 * @param {NotifyAdd}                        [args.notify]        Shows what an `itemsAdd` entry has to say.
 * @param {() => void}                       [args.onCancelled]   The user declined the entry's question; nothing was added.
 * @return {Promise<number>} How many items joined the canvas. Rejects when nothing could be added.
 */
export async function addAttachmentsToGallery({
	editor,
	store,
	galleryId,
	attachmentIds,
	position,
	layout,
	commitItemsStep,
	onUnavailable,
	newFiles = false,
	notify,
	onCancelled,
}) {
	const policy = resolveBoundGalleryAddPolicy(
		getBoundGallerySummaryFromEditor(editor)
	);
	if (policy.bound && !policy.addsToBindTarget) {
		throw new Error(policy.images.reason);
	}
	const toCanvas = (ids, at) =>
		addAttachmentsToPreviewCatalog({
			store,
			galleryId,
			attachmentIds: ids,
			position: at,
			layout,
			commitItemsStep,
			onUnavailable,
		});

	/** @type {ItemsAddContext} */
	const ctx = { editor, galleryId, attachmentIds, newFiles, notify };
	const entry = findItemsAddEntry(ctx);
	if (!entry) {
		return toCanvas(attachmentIds, position);
	}

	const answer = await entry.add(ctx);
	if (answer?.cancelled === true) {
		onCancelled?.();
		return 0;
	}

	const newToCanvas = filesNotOnCanvas(store, answeredAttachmentIds(answer));
	if (newToCanvas.length === 0) {
		return 0;
	}
	try {
		return await toCanvas(newToCanvas, 'end');
	} catch (cause) {
		// The files are on the bind target; a save from this canvas, which lacks them, would hide them.
		throw new Error(
			__(
				'The files were added to the folder, but could not be shown here. Reload the editor before you save.',
				'modula-best-grid-gallery'
			),
			{ cause }
		);
	}
}
