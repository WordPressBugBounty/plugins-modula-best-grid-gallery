<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
?>
<div class="<?php echo esc_attr(implode(' ', $data->item_classes)); ?>" <?php echo Modula_Helper::generate_attributes($data->item_attributes); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- generate_attributes() runs esc_attr() on each name and value, esc_url() on href. ?>>
	<div class="modula-item-content">
		<?php do_action('modula_item_before_link', $data); ?>

		<?php if (modula_item_object_renders_link_overlay($data)) : ?>
			<a<?php echo Modula_Helper::generate_attributes($data->link_attributes); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- generate_attributes() runs esc_attr() on each name and value, esc_url() on href. ?> class="<?php echo esc_attr(implode(' ', $data->link_classes)); ?>"></a>
			<?php endif ?>

			<?php
			do_action('modula_item_after_link', $data);

			do_action('modula_item_template_image', $data);

			do_action('modula_item_after_image', $data);
			?>

	</div>

</div>