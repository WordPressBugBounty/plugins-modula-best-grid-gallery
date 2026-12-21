/**
 * Load the page again from the server (the editor's Reload after a refused
 * save). Its own module so tests can observe it: jsdom cannot navigate.
 */
export function reloadPage() {
	window.location.reload();
}
