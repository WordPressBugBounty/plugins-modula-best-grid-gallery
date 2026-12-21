/**
 * Idle-timer behaviour for a lightbox instance.
 *
 * Modified and maintained by Modula (WPChill).
 */

import { addClass } from '../../utils/addClass.js';

/**
 * Install idle-timer methods on the host object.
 *
 * @param {Object} host Shared instance state.
 */
export function installIdle(host) {
	host.clearIdleTimer = function clearIdleTimer() {
		if (host.idleTimer) {
			clearTimeout(host.idleTimer);
		}
		host.idleTimer = undefined;
		document.removeEventListener('mousemove', host.onIdleMouseMove);
	};

	host.startIdleTimer = function startIdleTimer() {
		if (host.isIdle) {
			return;
		}
		if (host.idleTimer) {
			return;
		}
		const idleTimeout = host.getOption('idle');
		if (idleTimeout) {
			host.idleTimer = setTimeout(host.activateIdle, idleTimeout);
		}
	};

	host.activateIdle = function activateIdle() {
		if (!host.container) {
			return;
		}
		host.clearIdleTimer();
		addClass(host.container, 'is-idle');
		document.addEventListener('mousemove', host.onIdleMouseMove);
		host.isIdle = true;
	};

	host.resetIdle = function resetIdle() {
		if (host.isIdle) {
			host.deactivateIdle();
			host.startIdleTimer();
		}
	};

	host.deactivateIdle = function deactivateIdle() {
		host.clearIdleTimer();
		host.container?.classList.remove('is-idle');
		host.isIdle = false;
	};

	host.onIdleMouseMove = function onIdleMouseMove() {
		host.resetIdle();
	};
}
