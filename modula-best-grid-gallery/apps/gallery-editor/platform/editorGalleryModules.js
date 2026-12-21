/**
 * Gallery modules in the gallery editor (ADR 0062 part 3): the editor reads
 * the `modules` of `window.modulaGalleryExtensions`, the visitor page's queue,
 * so a module that changes the lightbox works in the preview as for visitors.
 * Layouts are not read here; the editor's come from the `canvasLayout` slot.
 *
 * Pro's editor entry pushes its modules there (not its visitor script, whose
 * chunks take React and the host from globals the editor does not set).
 *
 * @package
 */

import {
	connectGalleryExtensions,
	takeOverGalleryExtensions,
} from 'gallery-shared/modules/galleryExtensionsQueue';
import {
	configureGalleryModules,
	loadGalleryModules,
	registerGalleryModule,
	setGalleryModules,
} from 'gallery-shared/modules/galleryModules';
import { useEffect, useState } from '@wordpress/element';
import { getModulaSettingsEditorConfig } from '../config/modulaSettingsEditorConfig';

/**
 * @param {unknown} extension A pushed extension.
 */
function registerModulesOf(extension) {
	const modules = extension?.modules;
	if (!modules || typeof modules !== 'object') {
		return;
	}
	Object.entries(modules).forEach(([id, load]) => {
		registerGalleryModule(id, { contract: extension.contract, load });
	});
}

/**
 * Take the queue over and register every extension's modules (idempotent).
 */
export function connectEditorGalleryModules() {
	const contract = getModulaSettingsEditorConfig().extensionContract;
	configureGalleryModules({
		minimumContract: contract?.minimum,
		presentedModules: contract?.moved,
	});
	takeOverGalleryExtensions();
	connectGalleryExtensions(registerModulesOf);
}

/**
 * Load and fix the preview gallery's modules, as its payload lists them.
 *
 * @param {number|string} galleryId Preview gallery id.
 * @param {unknown}       moduleIds The payload's `modules`.
 * @return {Promise<void>} Settles once they are fixed.
 */
export async function loadEditorPreviewModules(galleryId, moduleIds) {
	const modules = await loadGalleryModules(moduleIds);
	setGalleryModules(galleryId, modules);
}

/**
 * Load the preview gallery's modules, and say once they are fixed: `Gallery`
 * reads them when it mounts (their `useGallery` and `chrome`), so the preview
 * waits for the first load, as the visitor bootstrap does. Later loads (a
 * refetched payload) fix them for the next mount without unmounting the
 * preview, whose store holds unsaved items.
 *
 * @param {number|string} galleryId Preview gallery id.
 * @param {unknown}       moduleIds The payload's `modules`.
 * @return {boolean} Whether the preview may mount.
 */
export function useEditorPreviewModulesReady(galleryId, moduleIds) {
	const [ready, setReady] = useState(false);
	useEffect(() => {
		if (!galleryId) {
			return undefined;
		}
		let current = true;
		loadEditorPreviewModules(galleryId, moduleIds).then(() => {
			if (current) {
				setReady(true);
			}
		});
		return () => {
			current = false;
		};
	}, [galleryId, moduleIds]);
	return ready;
}
