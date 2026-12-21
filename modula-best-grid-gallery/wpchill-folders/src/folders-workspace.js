/**
 * Folders workspace bootstrap (Media → Folders).
 */

import { createRoot } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import FoldersWorkspaceApp from './FoldersWorkspaceApp';
import './folders-workspace.scss';

const config = window.wpchillFoldersWorkspace || {};

if (config.restNonce) {
	apiFetch.use(apiFetch.createNonceMiddleware(config.restNonce));
}

// Storage is a host's (paid-code-to-pro 29): its own script registers its entries in the client
// registry from this config; this bundle compiles none of it.
const rootEl = document.getElementById('wpchill-folders-workspace');
if (rootEl) {
	createRoot(rootEl).render(
		<FoldersWorkspaceApp
			rowActions={config.rowActions}
			mediaUrl={config.mediaUrl}
			uploadUrl={config.uploadUrl}
			uploadNonce={config.uploadNonce}
			foldersUpsellUrl={config.foldersUpsellUrl}
		/>
	);
}
