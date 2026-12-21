/**
 * The item panel controls of the gallery type being edited: the
 * `ItemPanelControls` of its `canvasLayout` entry (ADR 0062 part 5, amended
 * 2026-12-03), such as Pro's Freeform Stacking box. The type is the form's,
 * so choosing another type hides them before a save. Nothing without an
 * entry for the type.
 */
import { useGallerySettingsFormBundle } from '../../form/GallerySettingsFormContext';
import { useEditorSlot } from '../../hooks/useEditorSlot';

/**
 * @param {Object} props
 * @param {number} props.storeIndex Catalog index of the edited item.
 */
export default function CanvasItemPanelControls({ storeIndex }) {
	const { form } = useGallerySettingsFormBundle();
	const canvasLayouts = useEditorSlot('canvasLayout');
	return (
		<form.Subscribe selector={(state) => state.values.general?.type}>
			{(type) => {
				const ItemPanelControls = canvasLayouts.find(
					(entry) => entry.id === type
				)?.ItemPanelControls;
				return ItemPanelControls ? (
					<ItemPanelControls storeIndex={storeIndex} />
				) : null;
			}}
		</form.Subscribe>
	);
}
