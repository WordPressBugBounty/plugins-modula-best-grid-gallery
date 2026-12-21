/**
 * Media Library list mode: the gallery select beside the bulk action "Add
 * Images to Modula Gallery". Grid mode has no Modula control of its own; the
 * selection bar offers "Add to gallery" there (folders-admin-ui ticket 14).
 */
jQuery(document).ready(function($) {
	var bulkActionTop = $('#bulk-action-selector-top'),
		bulkActionBottom = $('#bulk-action-selector-bottom'),
		tpl = wp.template( 'modula-gallery-selector');
	if( 'undefined' != typeof modulaGalleries.posts && 0 != modulaGalleries.posts.length ){
		if( 'undefined' != typeof bulkActionTop[0] ){
			modulaGalleries.pos = 'top';
			bulkActionTop.after( tpl( modulaGalleries ) );
		}

		if( 'undefined' != typeof bulkActionBottom[0] ){
			modulaGalleries.pos = 'bottom';
			bulkActionBottom.after( tpl( modulaGalleries ) );
		}
	}

	$(document).on('change', '#bulk-action-selector-top, #bulk-action-selector-bottom', function(){
		if( $(this).val() == 'modula_add_to_gallery' ){
			$('#modula_gallery_select_top, #modula_gallery_select_bottom').show();
		}else{
			$('#modula_gallery_select_top, #modula_gallery_select_bottom').hide();
		}
	} );
});
