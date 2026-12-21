/**
 * Panzoom: pans, zooms, rotates and flips an element inside its container.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { en_EN } from './l10n/en_EN.js';
import { installContent } from './core/content.js';
import { installScale } from './core/scale.js';
import { installActions } from './core/actions.js';
import { installGestures } from './core/gestures.js';

import { classes, ownClass } from '../compat/legacyDom.js';
let PanzoomAction;
let PanzoomZoomLevel;

// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (PanzoomAction) {
	PanzoomAction.Reset = 'reset';
	PanzoomAction.Zoom = 'zoom';
	PanzoomAction.ZoomIn = 'zoomIn';
	PanzoomAction.ZoomOut = 'zoomOut';
	PanzoomAction.ZoomTo = 'zoomTo';
	PanzoomAction.ToggleCover = 'toggleCover';
	PanzoomAction.ToggleFull = 'toggleFull';
	PanzoomAction.ToggleMax = 'toggleMax';
	PanzoomAction.IterateZoom = 'iterateZoom';
	PanzoomAction.Pan = 'pan';
	PanzoomAction.Swipe = 'swipe';
	PanzoomAction.Move = 'move';
	PanzoomAction.MoveLeft = 'moveLeft';
	PanzoomAction.MoveRight = 'moveRight';
	PanzoomAction.MoveUp = 'moveUp';
	PanzoomAction.MoveDown = 'moveDown';
	PanzoomAction.RotateCCW = 'rotateCCW';
	PanzoomAction.RotateCW = 'rotateCW';
	PanzoomAction.FlipX = 'flipX';
	PanzoomAction.FlipY = 'flipY';
	PanzoomAction.ToggleFS = 'toggleFS';
})(PanzoomAction || (PanzoomAction = {}));

// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (PanzoomZoomLevel) {
	PanzoomZoomLevel.Cover = 'cover';
	PanzoomZoomLevel.Full = 'full';
	PanzoomZoomLevel.Max = 'max';
})(PanzoomZoomLevel || (PanzoomZoomLevel = {}));

const PANZOOM_DEFAULT_POS = {
	x: 0,
	y: 0,
	scale: 1,
	angle: 0,
	flipX: 1,
	flipY: 1,
};

let PanzoomState;

// eslint-disable-next-line no-shadow -- TypeScript's enum form; the minifier inlines a free name.
(function (PanzoomState) {
	PanzoomState[(PanzoomState.Init = 0)] = 'Init';
	PanzoomState[(PanzoomState.Loading = 1)] = 'Loading';
	PanzoomState[(PanzoomState.Error = 2)] = 'Error';
	PanzoomState[(PanzoomState.Ready = 3)] = 'Ready';
	PanzoomState[(PanzoomState.Destroyed = 4)] = 'Destroyed';
})(PanzoomState || (PanzoomState = {}));

const DEFAULT_OPTIONS = {
	bounds: true,
	classes: {
		container: ownClass('panzoom'),
		wrapper: ownClass('panzoomWrapper'),
		content: ownClass('panzoomContent'),
		viewport: ownClass('panzoomViewport'),
	},
	clickAction: PanzoomAction.ToggleFull,
	dblClickAction: false,
	gestures: {},
	height: 'auto',
	l10n: en_EN,
	maxScale: 4,
	minScale: 1,
	mouseMoveFactor: 1,
	panMode: 'drag',
	protected: false,
	singleClickAction: false,
	spinnerTpl: `<div class="${classes('spinner')}"></div>`,
	wheelAction: PanzoomAction.Zoom,
	width: 'auto',
};

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

const Panzoom = (container, userOptions = {}, userPlugins = {}) => {
	const host = {
		// DOM elements
		container,
		wrapper: undefined,
		content: undefined,
		contentClone: undefined,
		viewport: undefined,

		// Subsystems
		gestures: undefined,
		tween: undefined,
		resizeObserver: undefined,

		// State
		lastMouseEvent: undefined,
		state: 0,
		options: { ...DEFAULT_OPTIONS, ...userOptions },
		plugins: {},
		currentTransform: { ...PANZOOM_DEFAULT_POS },
		targetTransform: { ...PANZOOM_DEFAULT_POS },
		cleanupCallbacks: [],
		listeners: new Map(),

		// Constants shared with feature modules.
		PANZOOM_DEFAULT_POS,
		DEFAULT_OPTIONS,
		PanzoomAction,

		// Set to the public API object after it is created below.
		panzoom: null,
	};

	// --- core infrastructure used by every module ----------------------------

	host.getOption = function (key) {
		const value = host.options[key];
		return value && typeof value === 'function'
			? value(host.panzoom)
			: value;
	};

	host.isReady = function () {
		return !!(
			host.container &&
			host.container.parentElement &&
			host.wrapper &&
			host.state === 3
		);
	};

	host.emit = function (eventName, ...args) {
		const callbacks = [...(host.listeners.get(eventName) || [])];
		if (host.options.on) {
			callbacks.push(host.options.on[eventName]);
		}
		for (const callback of callbacks) {
			if (callback && typeof callback === 'function') {
				callback(host.panzoom, ...args);
			}
		}
		if (eventName !== '*') {
			host.emit('*', eventName, ...args);
		}
	};

	// --- install feature modules ---------------------------------------------

	installContent(host);
	installScale(host);
	installActions(host);
	installGestures(host);

	// --- plugin bootstrap (stays in the factory) -----------------------------

	host.initPlugins = function () {
		for (const [pluginName, pluginFactory] of Object.entries({
			...userPlugins,
			...(host.options.plugins || {}),
		})) {
			if (
				pluginName &&
				!host.plugins[pluginName] &&
				pluginFactory instanceof Function
			) {
				const plugin = pluginFactory();
				plugin.init(host.panzoom);
				host.plugins[pluginName] = plugin;
			}
		}
		host.emit('initPlugins');
	};

	// --- public instance object ----------------------------------------------

	const panzoom = {
		canDrag: host.canDrag,
		canZoomIn: host.canZoomIn,
		canZoomOut: host.canZoomOut,
		canZoomToFull: host.canZoomToFull,
		destroy() {
			host.emit('destroy');

			for (const plugin of Object.values(host.plugins)) {
				plugin?.destroy(panzoom);
			}
			for (const cleanup of host.cleanupCallbacks) {
				cleanup();
			}

			if (host.wrapper) {
				host.wrapper.style.aspectRatio = '';
				host.wrapper.style.maxWidth = '';
				host.wrapper.style.maxHeight = '';
			}
			if (host.viewport) {
				host.viewport.style.width = '';
				host.viewport.style.height = '';
				host.viewport.style.transform = '';
			}

			host.wrapper = undefined;
			host.content = undefined;
			host.viewport = undefined;
			host.currentTransform = { ...PANZOOM_DEFAULT_POS };
			host.targetTransform = { ...PANZOOM_DEFAULT_POS };
			host.tween?.destroy();
			host.tween = undefined;
			host.gestures?.destroy();
			host.gestures = undefined;
			host.state = 4;

			return panzoom;
		},
		emit: host.emit,
		execute: host.execute,
		getBoundaries: host.getBoundaries,
		getContainer() {
			return host.container;
		},
		getContent() {
			return host.content;
		},
		getFullDim: host.getFullDim,
		getGestures() {
			return host.gestures;
		},
		getMousemovePos: host.getMousemovePos,
		getOptions() {
			return host.options;
		},
		getPlugins() {
			return host.plugins;
		},
		getScale: host.getScale,
		getStartPosition: host.getStartPosition,
		getState() {
			return host.state;
		},
		getTransform(afterAnimation) {
			return afterAnimation === true
				? host.targetTransform
				: host.currentTransform;
		},
		getTween() {
			return host.tween;
		},
		getViewport() {
			return host.viewport;
		},
		getWrapper() {
			return host.wrapper;
		},
		init() {
			host.state = 0;
			host.emit('init');
			host.initPlugins();
			host.initLayout();
			host.initResizeObserver();
			host.initContentLoading();
			return panzoom;
		},
		isDragging: host.isDragging,
		isExpanded: host.isExpanded,
		isFullsize: host.isFullsize,
		isMousemoveMode: host.isMousemoveMode,
		localize(str, params = []) {
			const translations = host.getOption('l10n') || {};
			str = String(str).replace(
				/\{\{(\w+)\}\}/g,
				(match, key) => translations[key] || match
			);
			for (let index = 0; index < params.length; index++) {
				str = str.split(params[index][0]).join(params[index][1]);
			}
			str = str.replace(/\{\{(.*?)\}\}/g, (match, token) => token);
			return str;
		},
		off(what, callback) {
			for (const eventName of what instanceof Array ? what : [what]) {
				if (host.listeners.has(eventName)) {
					host.listeners.set(
						eventName,
						host.listeners
							.get(eventName)
							.filter((listener) => listener !== callback)
					);
				}
			}
			return panzoom;
		},
		on(what, callback) {
			for (const eventName of what instanceof Array ? what : [what]) {
				host.listeners.set(eventName, [
					...(host.listeners.get(eventName) || []),
					callback,
				]);
			}
			return panzoom;
		},
		toggleFS: host.toggleFS,
		updateControls: host.updateControls,
		version: '1.0.0',
		willZoomIn: host.willZoomIn,
		willZoomOut: host.willZoomOut,
	};

	host.panzoom = panzoom;
	return panzoom;
};

Panzoom.l10n = { en_EN };
Panzoom.getDefaults = () => DEFAULT_OPTIONS;

export {
	PANZOOM_DEFAULT_POS,
	Panzoom,
	PanzoomAction,
	PanzoomState,
	PanzoomZoomLevel,
};
