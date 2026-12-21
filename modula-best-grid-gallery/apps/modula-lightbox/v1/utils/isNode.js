/**
 * Tells whether a value is a DOM node.
 *
 * Modified and maintained by Modula (WPChill).
 */

const isNode = (value) =>
	value && null !== value && value instanceof Element && 'nodeType' in value;

export { isNode };
