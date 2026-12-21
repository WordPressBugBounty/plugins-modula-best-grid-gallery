#!/usr/bin/env node
'use strict';

/**
 * Builds one UMD file from the ES modules of the lightbox library
 * (apps/modula-lightbox/).
 *
 * The library's shipped file is one flat scope inside a UMD wrapper.
 * webpack wraps every module in its own
 * function, so this script joins the modules itself: it walks the imports
 * from the entry the way ES modules are evaluated (a module's imports first,
 * in the order written, each module once), drops the import statements and
 * the `export` keywords, and puts the result in the wrapper. The entry's
 * `export { … }` list becomes the wrapper's exports, which the browser
 * branch of the wrapper puts on `window`.
 *
 * Because the modules end up in one scope, the source may only use what
 * means the same there:
 *   - `import { name } from './relative/file.js'`, without `as`;
 *   - `export const|let|var|class|function` in any module;
 *   - one `export { local, local as publicName }` list, in the entry only;
 *   - top-level names that are unique across all modules.
 * Anything else stops the build.
 *
 * Usage: node scripts/build-lightbox-umd.js <entry.js> <output.js> [--wrapper <name>]
 *   --wrapper published  (default) the wrapper as the library published it.
 *   --wrapper strict     the same wrapper with `===` and `!==`, as the
 *                        slider's carousel files have it after lint
 *                        corrections (apps/modula-lightbox/v0.1/).
 */

const fs = require('fs');
const path = require('path');
const acorn = require('acorn');

/**
 * The comparison operators of each wrapper. A file is built with the
 * operators of the file it replaces.
 */
const WRAPPER_OPERATORS = {
	published: { equal: '==', notEqual: '!=' },
	strict: { equal: '===', notEqual: '!==' },
};
const DEFAULT_WRAPPER = 'published';

/**
 * @param {{equal: string, notEqual: string}} operators Comparison operators.
 * @return {string} The opening of the UMD wrapper of the library's published
 *                  build, with readable names.
 */
function wrapperOpen({ equal, notEqual }) {
	return `!(function (root, factory) {
	'object' ${equal} typeof exports && 'undefined' ${notEqual} typeof module
		? factory(exports)
		: 'function' ${equal} typeof define && define.amd
		? define(['exports'], factory)
		: factory(
				((root =
					'undefined' ${notEqual} typeof globalThis
						? globalThis
						: root || self).window = root.window || {})
		  );
})(this, function (exports) {
	'use strict';
`;
}
const WRAPPER_CLOSE = '});\n';

/** Names the wrapper declares; a module may not declare them again. */
const WRAPPER_NAMES = ['exports'];

const EXPORTABLE_DECLARATIONS = [
	'VariableDeclaration',
	'ClassDeclaration',
	'FunctionDeclaration',
];

class BuildError extends Error {}

/**
 * @param {Object} module  Module record.
 * @param {Object} node    Syntax node the message is about.
 * @param {string} message What is wrong.
 * @return {BuildError} Error that names the file and line.
 */
function sourceError(module, node, message) {
	return new BuildError(`${module.file}:${node.loc.start.line}: ${message}`);
}

/**
 * @param {Object} pattern Binding pattern of a declarator.
 * @return {string[]} The names it declares.
 */
function patternNames(pattern) {
	switch (pattern.type) {
		case 'Identifier':
			return [pattern.name];
		case 'ObjectPattern':
			return pattern.properties.flatMap((property) =>
				patternNames(property.value || property.argument)
			);
		case 'ArrayPattern':
			return pattern.elements
				.filter(Boolean)
				.flatMap((element) => patternNames(element));
		case 'AssignmentPattern':
			return patternNames(pattern.left);
		case 'RestElement':
			return patternNames(pattern.argument);
		default:
			throw new BuildError(`Unknown binding pattern ${pattern.type}.`);
	}
}

/**
 * @param {Object} declaration Top-level declaration.
 * @return {string[]} The names it declares.
 */
function declaredNames(declaration) {
	if (declaration.type === 'VariableDeclaration') {
		return declaration.declarations.flatMap((declarator) =>
			patternNames(declarator.id)
		);
	}
	return [declaration.id.name];
}

/**
 * Reads the import of one statement.
 *
 * @param {Object} module    Module record.
 * @param {Object} statement ImportDeclaration node.
 * @return {{file: string, names: string[], node: Object}} What it imports.
 */
function readImport(module, statement) {
	const specifier = statement.source.value;
	const isRelativeFile =
		/^\.\.?\//.test(specifier) && specifier.endsWith('.js');
	if (!isRelativeFile) {
		throw sourceError(
			module,
			statement,
			`"${specifier}" is not a relative .js file.`
		);
	}
	const names = statement.specifiers.map((importSpecifier) => {
		const isPlainName =
			importSpecifier.type === 'ImportSpecifier' &&
			importSpecifier.imported.name === importSpecifier.local.name;
		if (!isPlainName) {
			throw sourceError(
				module,
				statement,
				'only `import { name }` is supported, without `as`, default or namespace imports.'
			);
		}
		return importSpecifier.local.name;
	});
	return {
		file: path.resolve(path.dirname(module.file), specifier),
		names,
		node: statement,
	};
}

/**
 * Reads the `export { … }` list of the entry.
 *
 * @param {Object} module    Module record.
 * @param {Object} statement ExportNamedDeclaration node without declaration.
 * @return {Array<{local: string, exported: string}>} The public names.
 */
function readExportList(module, statement) {
	if (statement.source) {
		throw sourceError(module, statement, 're-exports are not supported.');
	}
	return statement.specifiers.map((exportSpecifier) => ({
		local: exportSpecifier.local.name,
		exported: exportSpecifier.exported.name,
	}));
}

/**
 * Parses one module and records its imports, exports and top-level names.
 *
 * @param {string} file Absolute path.
 * @return {Object} Module record.
 */
function readModule(file) {
	const source = fs.readFileSync(file, 'utf8');
	const module = {
		file,
		source,
		imports: [],
		exportedNames: [],
		topLevelNames: [],
		exportKeywordRanges: [],
		exportList: null,
		exportListNode: null,
	};
	let tree;
	try {
		tree = acorn.parse(source, {
			ecmaVersion: 'latest',
			sourceType: 'module',
			locations: true,
		});
	} catch (error) {
		throw new BuildError(`${file}: ${error.message}`);
	}
	for (const statement of tree.body) {
		readTopLevelStatement(module, statement);
	}
	return module;
}

/**
 * @param {Object} module    Module record, filled in place.
 * @param {Object} statement Top-level statement of the module.
 */
function readTopLevelStatement(module, statement) {
	switch (statement.type) {
		case 'ImportDeclaration':
			module.imports.push(readImport(module, statement));
			return;
		case 'ExportNamedDeclaration':
			readExport(module, statement);
			return;
		case 'ExportDefaultDeclaration':
		case 'ExportAllDeclaration':
			throw sourceError(
				module,
				statement,
				'only named exports are supported.'
			);
		default:
			if (EXPORTABLE_DECLARATIONS.includes(statement.type)) {
				module.topLevelNames.push(...declaredNames(statement));
			}
	}
}

/**
 * @param {Object} module    Module record, filled in place.
 * @param {Object} statement ExportNamedDeclaration node.
 */
function readExport(module, statement) {
	if (!statement.declaration) {
		if (module.exportList) {
			throw sourceError(
				module,
				statement,
				'a module has one export list at most.'
			);
		}
		module.exportList = readExportList(module, statement);
		module.exportListNode = statement;
		return;
	}
	if (!EXPORTABLE_DECLARATIONS.includes(statement.declaration.type)) {
		throw sourceError(
			module,
			statement,
			`cannot export a ${statement.declaration.type}.`
		);
	}
	const names = declaredNames(statement.declaration);
	module.exportedNames.push(...names);
	module.topLevelNames.push(...names);
	module.exportKeywordRanges.push([
		statement.start,
		statement.declaration.start,
	]);
}

/**
 * Lists the modules in evaluation order: for each module its imports first,
 * in the order written; a module that is already listed or being listed (an
 * import cycle) is not listed again.
 *
 * @param {string} entryFile Absolute path of the entry.
 * @return {Object[]} Module records, the entry last.
 */
function collectModules(entryFile) {
	const modulesByFile = new Map();
	const ordered = [];
	const visit = (file, importer) => {
		if (modulesByFile.has(file)) {
			return;
		}
		if (!fs.existsSync(file)) {
			throw new BuildError(`${importer}: cannot find ${file}.`);
		}
		const module = readModule(file);
		modulesByFile.set(file, module);
		for (const imported of module.imports) {
			visit(imported.file, file);
		}
		ordered.push(module);
	};
	visit(entryFile, 'entry');
	checkImportedNames(ordered, modulesByFile);
	return ordered;
}

/**
 * @param {Object[]}            modules       Module records.
 * @param {Map<string, Object>} modulesByFile The same records by path.
 * @throws {BuildError} When a module imports a name its target does not export.
 */
function checkImportedNames(modules, modulesByFile) {
	for (const module of modules) {
		for (const imported of module.imports) {
			const target = modulesByFile.get(imported.file);
			const missing = imported.names.filter(
				(name) => !target.exportedNames.includes(name)
			);
			if (missing.length > 0) {
				throw sourceError(
					module,
					imported.node,
					`${target.file} does not export ${missing.join(', ')}.`
				);
			}
		}
	}
}

/**
 * @param {Object[]} modules Module records, the entry last.
 * @throws {BuildError} When the modules cannot share one scope.
 */
function checkSharedScope(modules) {
	const owners = new Map(WRAPPER_NAMES.map((name) => [name, 'the wrapper']));
	for (const module of modules) {
		for (const name of module.topLevelNames) {
			if (owners.has(name)) {
				throw new BuildError(
					`${module.file}: top-level name "${name}" is already declared by ${owners.get(
						name
					)}.`
				);
			}
			owners.set(name, module.file);
		}
	}
	const entry = modules[modules.length - 1];
	const listOutsideEntry = modules.find(
		(module) => module !== entry && module.exportList
	);
	if (listOutsideEntry) {
		throw new BuildError(
			`${listOutsideEntry.file}: only the entry may have an export list.`
		);
	}
	if (!entry.exportList || entry.exportList.length === 0) {
		throw new BuildError(`${entry.file}: the entry exports nothing.`);
	}
	const known = new Set(owners.keys());
	const unknown = entry.exportList.filter(({ local }) => !known.has(local));
	if (unknown.length > 0) {
		throw new BuildError(
			`${entry.file}: exports unknown name ${unknown
				.map(({ local }) => local)
				.join(', ')}.`
		);
	}
}

/**
 * @param {string}                  source Source text.
 * @param {Array<[number, number]>} ranges Character ranges to remove.
 * @return {string} The source without them.
 */
function removeRanges(source, ranges) {
	const descending = [...ranges].sort((a, b) => b[0] - a[0]);
	let text = source;
	for (const [start, end] of descending) {
		text = text.slice(0, start) + text.slice(end);
	}
	return text;
}

/**
 * @param {Object} module Module record.
 * @return {string} Its code for the shared scope: no imports, no `export`.
 */
function moduleCode(module) {
	const ranges = [
		...module.imports.map(({ node }) => [node.start, node.end]),
		...module.exportKeywordRanges,
	];
	if (module.exportListNode) {
		ranges.push([module.exportListNode.start, module.exportListNode.end]);
	}
	return removeRanges(module.source, ranges).trim();
}

/**
 * @param {string} source Source of the entry.
 * @return {string} The comment block the entry starts with, or ''.
 */
function leadingComment(source) {
	const match = /^\s*(\/\*[\s\S]*?\*\/)/.exec(source);
	return match ? match[1] : '';
}

/**
 * @param {string} entryFile         Absolute path of the entry.
 * @param {Object} [options]         Options.
 * @param {string} [options.wrapper] Name of the wrapper: a key of
 *                                   WRAPPER_OPERATORS.
 * @return {string} The UMD file.
 * @throws {BuildError} When the source cannot be joined or the wrapper name
 *                      is unknown.
 */
function buildUmd(entryFile, { wrapper = DEFAULT_WRAPPER } = {}) {
	if (!Object.hasOwn(WRAPPER_OPERATORS, wrapper)) {
		throw new BuildError(
			`Unknown wrapper "${wrapper}". Known: ${Object.keys(
				WRAPPER_OPERATORS
			).join(', ')}.`
		);
	}
	const modules = collectModules(entryFile);
	checkSharedScope(modules);
	const entry = modules[modules.length - 1];
	const rootDirectory = path.dirname(entryFile);
	const header = leadingComment(entry.source);
	const parts = [];
	if (header) {
		parts.push(header);
	}
	parts.push(
		`/* Built from ${path
			.relative(process.cwd(), rootDirectory)
			.split(path.sep)
			.join(
				'/'
			)}/ by scripts/build-lightbox-umd.js. Edit the source, not this file. */`,
		wrapperOpen(WRAPPER_OPERATORS[wrapper])
	);
	for (const module of modules) {
		const code =
			module === entry
				? moduleCode(module).replace(header, '').trim()
				: moduleCode(module);
		if (code) {
			parts.push(
				`// ${path
					.relative(rootDirectory, module.file)
					.split(path.sep)
					.join('/')}\n${code}\n`
			);
		}
	}
	parts.push(
		entry.exportList
			.map(({ local, exported }) => `exports.${exported} = ${local};`)
			.join('\n'),
		WRAPPER_CLOSE
	);
	return parts.join('\n');
}

/**
 * @param {string[]} argv Command-line arguments.
 * @return {?{files: string[], wrapper: string}} The two files and the wrapper
 *                                               name, or null when the
 *                                               arguments cannot be read.
 */
function parseArguments(argv) {
	const parsed = { files: [], wrapper: DEFAULT_WRAPPER };
	for (let index = 0; index < argv.length; index++) {
		const argument = argv[index];
		if (argument === '--wrapper') {
			parsed.wrapper = argv[++index];
		} else if (argument.startsWith('--')) {
			return null;
		} else {
			parsed.files.push(argument);
		}
	}
	const isComplete =
		parsed.files.length === 2 && typeof parsed.wrapper === 'string';
	return isComplete ? parsed : null;
}

/**
 * @param {string[]} argv Command-line arguments.
 * @return {number} Exit code.
 */
function main(argv) {
	const parsed = parseArguments(argv);
	if (!parsed) {
		console.error(
			'Usage: node scripts/build-lightbox-umd.js <entry.js> <output.js> [--wrapper <name>]'
		);
		return 2;
	}
	const [entryFile, outputFile] = parsed.files.map((file) =>
		path.resolve(file)
	);
	try {
		const output = buildUmd(entryFile, { wrapper: parsed.wrapper });
		fs.mkdirSync(path.dirname(outputFile), { recursive: true });
		fs.writeFileSync(outputFile, output);
		console.log(
			`${path.relative(process.cwd(), outputFile)}: ${output.length} bytes.`
		);
		return 0;
	} catch (error) {
		if (!(error instanceof BuildError)) {
			throw error;
		}
		console.error(error.message);
		return 1;
	}
}

if (require.main === module) {
	process.exitCode = main(process.argv.slice(2));
}

module.exports = { buildUmd, BuildError };
