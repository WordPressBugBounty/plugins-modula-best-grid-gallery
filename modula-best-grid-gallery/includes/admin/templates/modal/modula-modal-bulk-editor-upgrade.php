<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$settings = array(
	'classes'     => '',
	'dismissible' => true,
	'id'          => 'modula-modal-bulk-editor-upgrade-' . get_the_ID(),
);
?>
<div class='modula-modal__overlay bulk-editor'>
	<div class="modula-modal__frame <?php echo esc_attr( $settings['classes'] ); ?>" <?php if ( $settings['dismissible'] ) : ?>data-modula-modal-dismissible data-modula-modal-id="<?php echo esc_attr( $settings['id'] ); ?>"<?php endif; ?>>
		<div class="modula-modal__header">
			<button class="modula-modal__dismiss">
				<svg width="24" height="24" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img" aria-hidden="true" focusable="false">
					<path d="M13 11.8l6.1-6.3-1-1-6.1 6.2-6.1-6.2-1 1 6.1 6.3-6.5 6.7 1 1 6.5-6.6 6.5 6.6 1-1z"></path>
				</svg>
			</button>
		</div>
		<div class="modula-modal__body">
			<div class="modula-upsells-carousel-wrapper-modal">
				<div class="modula-upsells-carousel-modal">
					<div class="modula-upsell-modal modula-upsell-item-modal">
						<h2>
							<?php
							esc_html_e( 'Bulk Editor', 'modula-best-grid-gallery' );
							?>
						</h2>
						<h4 class="modula-upsell-description-modal">
							<?php
							esc_html_e( 'Editing many images at once is free in the new Modula editor.', 'modula-best-grid-gallery' );
							?>
						</h4>
						<ul class="modula-upsells-list-modal">
							<li>
								<?php
								esc_html_e( 'Edit the title, caption and alt text of your images in one table.', 'modula-best-grid-gallery' );
								?>
							</li>
							<li>
								<?php
								esc_html_e( 'Choose the hover effect of several images together.', 'modula-best-grid-gallery' );
								?>
							</li>
							<li>
								<?php
								esc_html_e( 'To use it here, find this gallery in your galleries list and choose "Convert to new editor".', 'modula-best-grid-gallery' );
								?>
							</li>
						</ul>
						<div class="modula-upsell-modal-buttons-wrap">
							<a target="_blank" href="<?php echo esc_url( \Modula\V2\Rest\Content_Page_Controller::admin_url() ); ?>" class="button-primary button"><?php esc_html_e( 'Open galleries list', 'modula-best-grid-gallery' ); ?></a>
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
</div>
