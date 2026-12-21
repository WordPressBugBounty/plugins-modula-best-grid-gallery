/**
 * Image licensing helpers for the React gallery (v2 bootstrap): the licence
 * box under a gallery. The licence line in the lightbox is Pro's module
 * (ADR 0062 part 3, paid-code-to-pro 40).
 *
 * @package
 */

/**
 * @param {Object} catalog License catalog from metadata.
 * @param {string} key     License key or CPT id.
 * @return {Object|null}
 */
export function getLicenseEntry(catalog, key) {
	if (!catalog || typeof catalog !== 'object' || !key || key === 'none') {
		return null;
	}
	const entry = catalog[key];
	if (!entry || typeof entry !== 'object') {
		return null;
	}
	return entry;
}

/**
 * The licence the box under the gallery shows: the one the payload names
 * (`metadata.siteLicense`). The server sends the site-wide licence while
 * "Show the license under galleries" is on, as on classic galleries; Pro's
 * Image Licensing replaces it there with the gallery's own (paid-code-to-pro
 * 40), so Lite reads none of the gallery's licensing settings.
 *
 * @param {Object} settings Grouped settings.
 * @param {Object} metadata Bootstrap metadata.
 * @return {string} A licence key of the catalog; '' for no box.
 */
export function resolveLicenseBoxKey(settings, metadata) {
	const type = String(settings?.general?.type || '').trim();
	if (type === 'video' || typeof metadata?.siteLicense !== 'string') {
		return '';
	}
	const key = metadata.siteLicense.trim();
	return getLicenseEntry(metadata?.licenseCatalog, key) ? key : '';
}
