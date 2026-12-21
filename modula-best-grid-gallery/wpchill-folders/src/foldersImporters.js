/**
 * Folders importers REST helpers (FileBird / HappyFiles / RML).
 */

const NS = '/wpchill-folders/v1';

/**
 * @return {{ path: string }}
 */
export function listImportersRequest() {
	return {
		path: `${NS}/importers`,
	};
}

/**
 * @param {string} id Importer id.
 * @return {{ path: string }}
 */
export function previewImporterRequest(id) {
	return {
		path: `${NS}/importers/${encodeURIComponent(String(id))}/preview`,
	};
}

/**
 * @param {string} id Importer id.
 * @return {{ path: string, method: string }}
 */
export function applyImporterRequest(id) {
	return {
		path: `${NS}/importers/${encodeURIComponent(String(id))}/apply`,
		method: 'POST',
	};
}

/**
 * @param {Array<{ id: string, available?: boolean }>|null|undefined} importers List.
 * @return {Array<{ id: string, available?: boolean }>}
 */
export function availableImporters(importers) {
	return (importers || []).filter((row) => row && row.available);
}
