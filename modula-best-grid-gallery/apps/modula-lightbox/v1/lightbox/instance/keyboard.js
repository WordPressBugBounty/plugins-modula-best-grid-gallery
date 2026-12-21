/**
 * Keyboard, pointer-dismiss and body-click behaviour for a lightbox instance.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { isNode } from '../../utils/isNode.js';

import { ATTR, elementHasClass } from '../../compat/legacyDom.js';
/** @type {Function} Shared event canceller – imported host carries it. */
const cancelEvent = (event) => {
	if (event.cancelable) {
		event.preventDefault();
	}
};

/**
 * Install keyboard / dismiss methods on the host object.
 *
 * @param {Object} host      Shared instance state.
 * @param {number} stateReady Value of LightboxState.Ready.
 */
export function installKeyboard(host, stateReady) {
	host.onPointerDown = function onPointerDown(event) {
		host.updateGestures();
		host.pointerDownPos = { x: event.clientX, y: event.clientY };
	};

	host.handleDismissClick = function handleDismissClick(event) {
		if (event.composedPath()[0].closest('[' + ATTR.close + ']')) {
			host.requestClose(event);
			return;
		}

		const wasDrag = (function (clickEvent) {
			if (!host.pointerDownPos) {
				return false;
			}
			const point =
				'clientX' in clickEvent
					? clickEvent
					: clickEvent.changedTouches[0];
			return (
				!!point &&
				(Math.abs(point.clientX - host.pointerDownPos.x) > 10 ||
					Math.abs(point.clientY - host.pointerDownPos.y) > 10)
			);
		})(event);

		if (wasDrag) {
			return;
		}

		host.emit('backdropClick', event);
		if (event.defaultPrevented) {
			return;
		}
		if (host.getOption('backdropClick')) {
			host.requestClose(event);
		}
	};

	host.onKeydown = function onKeydown(event) {
		if (!host.isTopMost()) {
			return;
		}
		if (host.state !== stateReady) {
			return;
		}
		const key = event.key;
		const keyboard = host.getOption('keyboard');
		if (!keyboard) {
			return;
		}
		if (event.ctrlKey || event.altKey || event.shiftKey) {
			return;
		}
		const targetEl = event.composedPath()[0];
		if (!isNode(targetEl)) {
			return;
		}
		if (
			'Escape' !== key &&
			((element) => {
				const selector = [
					'input',
					'textarea',
					'select',
					'option',
					'video',
					'iframe',
					'[contenteditable]',
					'[data-selectable]',
					'[data-draggable]',
				].join(',');
				return element.matches(selector) || element.closest(selector);
			})(targetEl)
		) {
			return;
		}

		host.emit('keydown', event);
		if (event.defaultPrevented) {
			return;
		}
		const action = keyboard[key];
		if (action) {
			switch (action) {
				case 'close':
					host.requestClose(event);
					break;
				case 'next':
					cancelEvent(event);
					host.carousel?.next();
					break;
				case 'prev':
					cancelEvent(event);
					host.carousel?.prev();
					break;
			}
		}
	};

	host.onBodyClick = function onBodyClick(event) {
		if (!host.isTopMost()) {
			return;
		}
		if (host.state !== stateReady) {
			return;
		}
		host.resetIdle();
		if (event.defaultPrevented) {
			return;
		}
		const targetEl = event.composedPath()[0];
		const isCloseButton = !!targetEl.closest('[' + ATTR.close + ']');
		const isBackdrop = elementHasClass(targetEl, 'backdrop');
		if (isCloseButton || isBackdrop) {
			host.handleDismissClick(event);
		}
	};

	host.updateGestures = function updateGestures() {
		if (host.gestures) {
			if (host.getOption('dragToClose')) {
				host.gestures.enable();
			} else {
				host.gestures.disable();
			}
		}
	};
}
