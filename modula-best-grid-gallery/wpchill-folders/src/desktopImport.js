/**
 * Desktop folder drag → recreate media folder structure (W3).
 */

const NS = '/wpchill-folders/v1';

/**
 * @param {string} path Relative path.
 * @return {string}
 */
export function normalizeRelativePath(path) {
	return String(path || '')
		.replace(/\\/g, '/')
		.replace(/^\/+|\/+$/g, '')
		.trim();
}

/**
 * @param {Array<{ webkitRelativePath?: string, name?: string }|File>|FileList|null|undefined} files Files.
 * @return {boolean}
 */
export function isDesktopFolderDrop(files) {
	const list = filesToArray(files);
	return list.some((file) => {
		const rel = normalizeRelativePath(file.webkitRelativePath || '');
		return rel.includes('/');
	});
}

/**
 * @param {Array<{ webkitRelativePath?: string, name?: string }|File>|FileList|null|undefined} files Files.
 * @return {string[]}
 */
export function relativePathsFromFiles(files) {
	return filesToArray(files)
		.map((file) => {
			const rel = normalizeRelativePath(file.webkitRelativePath || '');
			if (rel) {
				return rel;
			}
			return normalizeRelativePath(file.name || '');
		})
		.filter(Boolean);
}

/**
 * Client-side plan (mirrors PHP Desktop_Tree_Planner) for tests / optimistic UI.
 *
 * @param {string[]} relativePaths Paths.
 * @return {{ folders: Array<{path:string,name:string,parent_path:string}>, files: Array<{relative_path:string,folder_path:string,filename:string}> }}
 */
export function planDesktopTree(relativePaths) {
	const folderPaths = {};
	const files = [];

	(relativePaths || []).forEach((raw) => {
		const path = normalizeRelativePath(raw);
		if (!path || path.includes('..')) {
			return;
		}
		const parts = path.split('/').filter(Boolean);
		const filename = parts.pop();
		if (!filename) {
			return;
		}
		const folderPath = parts.join('/');
		files.push({
			relative_path: path,
			folder_path: folderPath,
			filename,
		});

		let accum = '';
		parts.forEach((segment) => {
			const parent = accum;
			accum = accum ? `${accum}/${segment}` : segment;
			folderPaths[accum] = {
				path: accum,
				name: segment,
				parent_path: parent,
			};
		});
	});

	const folders = Object.values(folderPaths).sort((a, b) => {
		const da = a.path.split('/').length;
		const db = b.path.split('/').length;
		if (da === db) {
			return a.path.localeCompare(b.path);
		}
		return da - db;
	});

	return { folders, files };
}

/**
 * @param {{ paths: string[], parentId?: number|null }} args Args.
 * @return {{ path: string, method: string, data: Object }}
 */
export function desktopPlanRequest({ paths, parentId = null }) {
	const data = {
		paths: (paths || []).map(String),
	};
	if (parentId) {
		data.parent_id = Number(parentId);
	}
	return {
		path: `${NS}/import/desktop-plan`,
		method: 'POST',
		data,
	};
}

/**
 * Match a File to the REST file map entry.
 *
 * @param {File}                                                     file   File.
 * @param {Array<{ relative_path: string, folder_id: number|null }>} mapped Files from REST.
 * @return {{ relative_path: string, folder_id: number|null }|null}
 */
export function matchMappedFile(file, mapped) {
	const rel = normalizeRelativePath(
		file.webkitRelativePath || file.name || ''
	);
	const rows = Array.isArray(mapped) ? mapped : [];
	return rows.find((row) => row.relative_path === rel) || null;
}

/**
 * Upload one file via core async-upload.php into an optional media folder.
 *
 * @param {File}                                         file     File.
 * @param {number|null}                                  folderId Folder id.
 * @param {{ uploadUrl?: string, uploadNonce?: string }} options  Upload endpoints.
 * @return {Promise<unknown>}
 */
export async function uploadFileToFolder(file, folderId, options = {}) {
	const uploadUrl = String(options.uploadUrl || '');
	const uploadNonce = String(options.uploadNonce || '');
	if (!uploadUrl || !uploadNonce || !file) {
		throw new Error('Upload is not configured.');
	}

	const body = new FormData();
	body.append('name', file.name);
	body.append('action', 'upload-attachment');
	body.append('_wpnonce', uploadNonce);
	body.append('async-upload', file, file.name);
	if (folderId) {
		body.append('wpchill_folder', String(folderId));
	}

	const response = await fetch(uploadUrl, {
		method: 'POST',
		body,
		credentials: 'same-origin',
	});
	const payload = await response.json();
	if (!response.ok || payload?.success === false) {
		const message =
			payload?.data?.message || payload?.message || 'Upload failed.';
		throw new Error(String(message));
	}
	return payload;
}

/**
 * Create folder structure then upload each file into its mapped folder.
 *
 * @param {FileList|File[]}                                                                          files   Files from a desktop folder drop.
 * @param {{ parentId?: number|null, uploadUrl?: string, uploadNonce?: string, apiFetch: Function }} options Options.
 * @return {Promise<{ created: number, uploaded: number }>}
 */
export async function importDesktopFolderDrop(files, options) {
	const apiFetch = options.apiFetch;
	const paths = relativePathsFromFiles(files);
	const parentId =
		typeof options.parentId === 'number' && options.parentId > 0
			? options.parentId
			: null;

	const planned = await apiFetch(desktopPlanRequest({ paths, parentId }));
	const mapped = planned?.files || [];
	const list = filesToArray(files);
	let uploaded = 0;

	for (const file of list) {
		const row = matchMappedFile(file, mapped);
		const folderId = row?.folder_id || parentId || null;
		await uploadFileToFolder(file, folderId, options);
		uploaded += 1;
	}

	return {
		created: Number(planned?.created) || 0,
		uploaded,
	};
}

/**
 * @param {unknown} files Files-like.
 * @return {Array<File|{webkitRelativePath?: string, name?: string}>}
 */
function filesToArray(files) {
	if (!files) {
		return [];
	}
	if (Array.isArray(files)) {
		return files;
	}
	try {
		return Array.from(files);
	} catch (e) {
		return [];
	}
}
