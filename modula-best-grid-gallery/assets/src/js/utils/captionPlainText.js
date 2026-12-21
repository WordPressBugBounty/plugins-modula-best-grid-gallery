/**
 * An image caption as plain text: captions may hold HTML (links, bold text),
 * and the block's editor preview prints text only.
 *
 * @param {string|null|undefined} html Caption HTML.
 * @return {string} Its text, entities decoded, on one line.
 */
export function captionPlainText(html) {
	if (!html) {
		return '';
	}

	// DOMParser builds an inert document: nothing in the caption runs or loads.
	const doc = new window.DOMParser().parseFromString(html, 'text/html');
	doc.querySelectorAll('script, style').forEach((element) =>
		element.remove()
	);
	// Text on separate lines would otherwise join into one word.
	doc.querySelectorAll('br, p, div, li').forEach((element) => {
		element.before(' ');
		element.after(' ');
	});

	return doc.body.textContent.replace(/\s+/g, ' ').trim();
}
