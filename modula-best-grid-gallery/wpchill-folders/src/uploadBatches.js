/**
 * Finished upload batches, read from WordPress's upload queue.
 *
 * `wp.Uploader.queue` holds a model for every file of every uploader on the
 * page (the Media Library's own and each media modal's). A failed file's
 * model is destroyed, which removes it from the queue. WordPress empties the
 * queue (`reset`) only when the last file of a batch is saved, so finished
 * models can stay in it after a failure: a batch is counted by the saved
 * files no callback has covered yet, not by what the queue holds.
 *
 * WordPress saves a file on one of two paths, and both can run in one batch:
 * - classic Plupload (`async-upload.php`) turns the model's `uploading` false
 *   with a `change:uploading` event;
 * - from WordPress 7.2, the client-side pipeline (`media-frame-upload.js`,
 *   `POST /wp/v2/media` + `finalize`) turns it false silently, so only the
 *   next queue event (another file's change or removal, or the `reset`)
 *   shows that its file is saved.
 */

const QUEUE_EVENTS = 'change:uploading remove';

/**
 * @param {Object} queue The upload queue (a Backbone collection).
 * @return {boolean} Whether a file is still being uploaded.
 */
function hasUploadInFlight(queue) {
	return queue.some((attachment) => attachment.get('uploading') === true);
}

/**
 * @param {Object} attachment A file's model.
 * @return {boolean} Whether its file is saved.
 */
function isSaved(attachment) {
	return attachment.get('uploading') === false;
}

/**
 * Call back once per batch of uploads, when its last file is saved or has
 * failed. A batch in which every file failed does not call back.
 *
 * @param {Object|undefined} queue   `wp.Uploader.queue`; absent where the page has no uploader.
 * @param {() => void}       onBatch Called after a batch that saved at least one file.
 * @return {() => void} Stops watching.
 */
export function watchUploadBatches(queue, onBatch) {
	const isWatchable =
		typeof queue?.on === 'function' &&
		typeof queue.off === 'function' &&
		typeof queue.some === 'function' &&
		typeof queue.filter === 'function';
	if (!isWatchable) {
		return () => {};
	}

	/** @type {WeakSet<Object>} Saved files a callback already covered. */
	const covered = new WeakSet();

	/**
	 * Call back when a saved file is one no callback covered yet.
	 *
	 * @param {Object[]} saved Saved files of the batch that just ended.
	 * @return {void}
	 */
	const finishBatch = (saved) => {
		if (!saved.some((attachment) => !covered.has(attachment))) {
			return;
		}
		saved.forEach((attachment) => covered.add(attachment));
		onBatch();
	};

	const onQueueChange = () => {
		if (hasUploadInFlight(queue)) {
			return;
		}
		finishBatch(queue.filter(isSaved));
	};

	/**
	 * Core resets the queue when its last file is saved; the files it removed
	 * are in `options.previousModels`.
	 *
	 * @param {Object} collection The queue.
	 * @param {Object} [options]  Backbone's reset options.
	 * @return {void}
	 */
	const onQueueReset = (collection, options) => {
		finishBatch((options?.previousModels || []).filter(isSaved));
	};

	queue.on(QUEUE_EVENTS, onQueueChange);
	queue.on('reset', onQueueReset);
	return () => {
		queue.off(QUEUE_EVENTS, onQueueChange);
		queue.off('reset', onQueueReset);
	};
}
