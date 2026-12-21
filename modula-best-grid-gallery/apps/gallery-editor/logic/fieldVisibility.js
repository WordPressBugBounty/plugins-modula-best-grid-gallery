import { isNonDefaultLightboxChrome } from '../../gallery-shared/utils/lightboxChromeId';
import formRules from '../data/form-rules.json';
import { contributedVisibilityRules } from '../data/settingsContributions';
import { getModulaSettingsEditorConfig } from '../config/modulaSettingsEditorConfig';
import { getEffectiveGroupedPathValue } from './effectiveSettingsValue';
import { resolveProGateLock } from './proGateLock';
import { getLiveGalleryPhotoCount } from './liveGalleryPhotoCount';
import { getLiveGalleryStorageImageCount } from './liveGalleryStorageImageCount';
import { isWpTruthy } from './wpTruthy';

/**
 * Editor state outside the settings that a rule can test with `fact` instead
 * of `path`. A fact must be followed by the views that show its fields (see
 * `useLiveGalleryPhotoCount`, `useLiveGalleryStorageImageCount`).
 *
 * @type {Record<string, () => unknown>}
 */
const EDITOR_FACTS = {
	galleryPhotoCount: getLiveGalleryPhotoCount,
	galleryStorageImageCount: getLiveGalleryStorageImageCount,
};

/**
 * The current value of an editor fact, for a row that shows it (an info
 * callout's `countFact`).
 *
 * @param {string} name Fact name from `EDITOR_FACTS`.
 * @return {unknown} Its value; undefined for an unlisted fact.
 */
export function readEditorFact(name) {
	return Object.prototype.hasOwnProperty.call(EDITOR_FACTS, name)
		? EDITOR_FACTS[name]()
		: undefined;
}

/**
 * @param {{ path?: string, fact?: string }}        when    Leaf condition.
 * @param {Record<string, Record<string, unknown>>} grouped Current grouped settings.
 * @return {{ known: boolean, value?: unknown }} The tested value; unknown for an unlisted fact.
 */
function resolveConditionValue(when, grouped) {
	if (when.fact === undefined) {
		return {
			known: true,
			value: getEffectiveGroupedPathValue(grouped, when.path),
		};
	}
	if (!Object.prototype.hasOwnProperty.call(EDITOR_FACTS, when.fact)) {
		return { known: false };
	}
	return { known: true, value: EDITOR_FACTS[when.fact]() };
}

/**
 * @param {{
 *   path?: string,
 *   fact?: string,
 *   eq?: string|boolean,
 *   in?: string[],
 *   truthy?: boolean,
 *   neq?: string|boolean,
 *   all?: Array<{ path?: string, eq?: string|boolean, in?: string[], truthy?: boolean, all?: unknown[], any?: unknown[] }>,
 *   any?: Array<{ path?: string, eq?: string|boolean, in?: string[], truthy?: boolean, all?: unknown[], any?: unknown[] }>,
 * }} when Rule condition (`all` = AND, `any` = OR of sub-conditions; `fact` reads `EDITOR_FACTS`).
 * @param {Record<string, Record<string, unknown>>}                                                                                 grouped Current grouped settings.
 * @return {boolean} Whether the rule’s condition matches the current grouped state (missing/empty paths use schema defaults).
 */
export function evaluateWhen(when, grouped) {
	if (!when) {
		return true;
	}
	if (Array.isArray(when.all) && when.all.length > 0) {
		return when.all.every((w) => evaluateWhen(w, grouped));
	}
	if (Array.isArray(when.any) && when.any.length > 0) {
		return when.any.some((w) => evaluateWhen(w, grouped));
	}
	if (!when.path && when.fact === undefined) {
		return true;
	}
	const { known, value } = resolveConditionValue(when, grouped);
	// An unknown fact is a rule typo: fail closed rather than show the field.
	if (!known) {
		return false;
	}
	const normStr = (v) =>
		v === null || v === undefined ? '' : String(v).trim();
	if (when.neq !== undefined) {
		return normStr(value) !== normStr(when.neq);
	}
	if (when.truthy === true) {
		return isWpTruthy(value);
	}
	if (when.in && Array.isArray(when.in)) {
		const cur = normStr(value);
		return when.in.some((x) => normStr(x) === cur);
	}
	if (when.eq !== undefined) {
		if (when.eq === true) {
			return isWpTruthy(value);
		}
		if (when.eq === false) {
			return !isWpTruthy(value);
		}
		return normStr(value) === normStr(when.eq);
	}
	return true;
}

/**
 * Whether `schema.editorDisabledWhen` matches (control should be disabled, row stays visible).
 *
 * @param {Object|null|undefined}                   schemaObj Field schema from form export.
 * @param {Record<string, Record<string, unknown>>} grouped   Current grouped settings.
 * @return {boolean} True when the control should be disabled.
 */
export function isEditorDisabledWhen(schemaObj, grouped) {
	if (!schemaObj || typeof schemaObj !== 'object') {
		return false;
	}
	const when = schemaObj.editorDisabledWhen;
	if (!when || typeof when !== 'object') {
		return false;
	}
	return evaluateWhen(when, grouped);
}

/**
 * Whether `schema.editorVisibleWhen` matches (row hidden when false).
 *
 * @param {Object|null|undefined}                   schemaObj Field schema from form export.
 * @param {Record<string, Record<string, unknown>>} grouped   Current grouped settings.
 * @return {boolean} True when the row should show.
 */
export function isEditorVisibleWhen(schemaObj, grouped) {
	if (!schemaObj || typeof schemaObj !== 'object') {
		return true;
	}
	const when = schemaObj.editorVisibleWhen;
	if (!when || typeof when !== 'object') {
		return true;
	}
	return evaluateWhen(when, grouped);
}

/** @type {{ contributions: unknown, rules: object[] } | null} */
let visibilityRulesCache = null;

/**
 * `form-rules.json` with the rules of fields Pro registered in front: each of
 * those targets only its own field. Built once per boot-data contributions.
 *
 * @param {unknown} contributions `settingsContributions` boot data.
 * @return {object[]} Visibility rules, first match wins.
 */
function getVisibilityRules(contributions) {
	if (
		visibilityRulesCache === null ||
		visibilityRulesCache.contributions !== contributions
	) {
		visibilityRulesCache = {
			contributions,
			rules: [
				...contributedVisibilityRules(contributions),
				...(Array.isArray(formRules.visibility)
					? formRules.visibility
					: []),
			],
		};
	}
	return visibilityRulesCache.rules;
}

/**
 * Lite rows that still hide for an exact non-default lightbox chrome. That
 * chrome places the caption and the thumbnails itself, and its shell has no
 * thumbnails toggle and no comments sidebar. Pro's form rules hide the same rows.
 */
const LITE_DEFAULT_CHROME_ONLY_PATHS = new Set([
	'lightbox.captionPosition',
	'lightbox.thumbsPosition',
	'lightbox.thumbs',
	'comments.commentStatus',
]);

/**
 * Lite visibility for a field that declares `editorShowInLite`.
 *
 * `false` hides the row. `true` shows it and skips `visibleWhen` and form
 * rules. The rows only the default lightbox chrome uses are the exception:
 * they hide for an exact non-default lightbox chrome.
 *
 * @param {Object}                                            schemaObj Field schema.
 * @param {string}                                            path      Grouped path.
 * @param {Record<string, Record<string, unknown>>|undefined} grouped   Current editor state.
 * @return {boolean} Whether the row shows in Lite.
 */
function isLiteDeclaredFieldVisible(schemaObj, path, grouped) {
	if (schemaObj.editorShowInLite !== true) {
		return false;
	}
	if (!LITE_DEFAULT_CHROME_ONLY_PATHS.has(path)) {
		return true;
	}
	return !isNonDefaultLightboxChrome(grouped?.lightbox?.chrome);
}

/**
 * Whether a schema field should show, given optional pathPattern rules.
 *
 * @param {{ groupedPath: string }}                 field   Schema field descriptor.
 * @param {Record<string, Record<string, unknown>>} grouped Current editor state.
 * @return {boolean} True if no rule hides this field path, or `when` passes.
 */
export function isFieldVisible(field, grouped) {
	const path = field.groupedPath || '';
	const schemaObj =
		field.schema && typeof field.schema === 'object' ? field.schema : null;
	// Editor-only: control lives elsewhere (e.g. preview chrome) — keep in form state, hide sidebar row.
	if (schemaObj && schemaObj.editorOmitFromSettingsSidebar === true) {
		return false;
	}

	const editor = getModulaSettingsEditorConfig();
	const isPro = Boolean(editor?.isPro);
	// Lite: a declared `editorShowInLite` decides the row here, before
	// `visibleWhen` and form rules. A field without the key stays eligible.
	if (
		!isPro &&
		schemaObj &&
		Object.prototype.hasOwnProperty.call(schemaObj, 'editorShowInLite')
	) {
		return isLiteDeclaredFieldVisible(schemaObj, path, grouped);
	}

	// Pro: hide dependent settings when the extension is off-plan or disabled (e.g. Speed Up).
	if (isPro && field.schema && typeof field.schema === 'object') {
		const slug = field.schema.editorRequiresExtensionEnabled;
		if (typeof slug === 'string' && slug.trim() !== '') {
			const { allowed } = resolveProGateLock(
				{ kind: 'requiresExtension', extensionSlug: slug.trim() },
				editor
			);
			if (!allowed) {
				return false;
			}
		}
	}

	if (!isEditorVisibleWhen(schemaObj, grouped)) {
		return false;
	}

	const rules = getVisibilityRules(editor.settingsContributions);
	if (rules.length === 0) {
		return true;
	}
	for (const rule of rules) {
		if (!rule.pathPattern) {
			continue;
		}
		try {
			const re = new RegExp(rule.pathPattern);
			if (!re.test(path)) {
				continue;
			}
			return evaluateWhen(rule.when, grouped);
		} catch {
			continue;
		}
	}
	return true;
}
