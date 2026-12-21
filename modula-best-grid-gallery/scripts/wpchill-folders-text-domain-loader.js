/**
 * webpack loader: the folders library's source with Modula's text domain
 * (paid-code-to-pro 14; see wpchill-folders-text-domain.js). Applied before
 * Babel to the library's `src/`, so every bundle that compiles library code
 * has Modula's domain, built from the repository or from the package.
 */

'use strict';

const {
	LIBRARY_DOMAIN,
	MODULA_DOMAIN,
	rewriteTextDomain,
} = require('./wpchill-folders-text-domain');

module.exports = function wpchillFoldersTextDomainLoader(source) {
	return rewriteTextDomain(source, LIBRARY_DOMAIN, MODULA_DOMAIN);
};
