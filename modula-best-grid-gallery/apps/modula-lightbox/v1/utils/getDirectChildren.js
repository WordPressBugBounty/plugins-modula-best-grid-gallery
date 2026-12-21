/**
 * Lists the direct children of an element that match a selector.
 *
 * Modified and maintained by Modula (WPChill).
 */

const getDirectChildren = (parent, selector) => {
	const children = [];
	parent.childNodes.forEach((child) => {
		if (
			child.nodeType === Node.ELEMENT_NODE &&
			(!selector || child.matches(selector))
		) {
			children.push(child);
		}
	});
	return children;
};

export { getDirectChildren };
