/**
 * "Create bound gallery" on a media folder or remote prefix row opens the Pro
 * upgrade modal. The bound gallery is Pro's: where Pro supplies it, Pro
 * dequeues this script and answers the row action with its own.
 */
(function ($) {
	'use strict';

	var ROW_ACTION_EVENT = 'wpchill-folders-row-action';
	var UPSELL = 'bound-gallery';
	var config = window.modulaBoundGallery || {};

	/**
	 * @return {void}
	 */
	function openUpsellModal() {
		if (!config.ajaxUrl || typeof $ === 'undefined') {
			return;
		}

		$.get(
			config.ajaxUrl,
			{
				action: 'modula_modal-' + UPSELL + '_upgrade',
			},
			function (html) {
				$('body').addClass('modal-open');
				$('body').append(html);

				var $overlay = $('.modula-modal__overlay.' + UPSELL);
				$overlay.find('.modula-modal__dismiss').on('click', function () {
					$overlay.remove();
					$('body').removeClass('modal-open');
				});
			}
		);
	}

	window.addEventListener(ROW_ACTION_EVENT, function (event) {
		var detail = event && event.detail ? event.detail : {};
		if (detail.actionId !== config.actionId) {
			return;
		}
		if (detail.slot !== 'media_folder' && detail.slot !== 'remote_prefix') {
			return;
		}

		openUpsellModal();
	});
})(window.jQuery);
