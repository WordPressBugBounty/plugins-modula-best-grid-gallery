/**
 * The toolbar inside the selected tile, for every type whose canvas does not
 * draw its own (`ownsTileToolbar` on its `canvasLayout` entry: Pro's
 * arrangeable Freeform draws one beside the tile, with stacking). Inside the
 * tile because most layouts clip their tiles; placed at the canvas's
 * near-top offset. Rendered through the preview admin actions' slot.
 */
import { useContext } from '@wordpress/element';
import { useSelector } from 'react-redux';
import { GalleryPreviewAdminActionsContext } from 'gallery-shared/preview';
import { useCanvasLayoutEntry } from '../../hooks/useCanvasLayoutEntry';
import { selectedTileActions } from '../../utils/selectedTileActions';
import TileToolbar, { TILE_SELECT_BUTTON_SELECTOR } from './TileToolbar';

const findSelectButton = (toolbar) =>
	toolbar
		.closest('.modula-gallery-preview-item-admin')
		?.querySelector(TILE_SELECT_BUTTON_SELECTOR) ?? null;

/**
 * @param {Object} props
 * @param {number} props.storeIndex Selected store index.
 * @param {Object} props.itemData   Selected catalog row.
 */
export default function SelectedTileToolbar({ storeIndex, itemData }) {
	const adminActions = useContext(GalleryPreviewAdminActionsContext);
	const galleryType = useSelector((state) => state.gallery.config?.type);
	const canvasEntry = useCanvasLayoutEntry(galleryType);
	if (canvasEntry?.ownsTileToolbar?.(adminActions?.previewViewport)) {
		return null;
	}
	const { edit, onRemove } = selectedTileActions(
		itemData,
		storeIndex,
		galleryType,
		adminActions
	);
	return (
		<TileToolbar
			className="modula-tile-toolbar--in-tile"
			findSelectButton={findSelectButton}
			edit={edit}
			onRemove={onRemove}
		/>
	);
}
