/**
 * Exposes Lite settings-editor host hooks/components for Pro extension bundles.
 * Pro must call these (same module references) so React context / QueryClient match.
 */

import {
	GalleryPreviewAdminActionsContext,
	InteractionGridGuide,
	asGalleryItemList,
	buildFilterBarDynamicCss,
	buildPaginationDynamicCss,
	changeFreeformStacking,
	constrainFreeformPlacement,
	freeformRectangle,
	freeformSurfaceWidth,
	galleryRootSelector,
	getCustomGridEditorDragCancelSelector,
	paginationFromGroupedSettings,
	resolveFilterBarPlacements,
	resolveFilterLayoutShellClass,
	resolveFilterPositioning,
} from 'gallery-shared/preview';
import * as galleryHost from 'gallery-shared/host';
import { useExtensionImportHost } from './ExtensionImportHostContext';
import { createTakeoverImportModal } from './createTakeoverImportModal';
import TakeoverImportDialogShell from '../components/import-dialog/TakeoverImportDialogShell';
import {
	galleryUploadPost,
	parseUploadAttachmentId,
	importFoldersToMediaLibrary,
	importZipToMediaLibrary,
} from '../api/galleryUploadApi';
import {
	previewCoreItemsToSaveMergedPayload,
	reanchorEmbeddedRowsInMergedList,
} from '../utils/embeddedGalleryItems';
import {
	commitPreviewCatalog,
	removePreviewItemAtStoreIndex,
} from '../utils/previewItemsCommit';
import { getGalleryPreviewReduxStore } from '../utils/previewReduxStoreRef';
import {
	buildVideoRowsFromPlaylistSnaps,
	buildVideoTemplateRow,
	insertVideoRows,
	nextVideoTemplateId,
} from '../utils/videoTemplateItems';
import { openVideoMediaLibrary } from '../utils/openVideoMediaLibrary';
import { resolveGalleryAdminPostId } from '../utils/resolveGalleryAdminPostId';
import { buildPatchPayload } from '../logic/buildPatchPayload';
import {
	cloneGroupedSettings,
	serializeGroupedForServerRef,
} from '../form/useGallerySettingsForm';
import { normalizeGroupedDefaults } from '../logic/groupedSettingsNormalize';
import { useWatermarkPreviewSelection } from '../context/WatermarkPreviewSelectionContext';
import { usePreviewReduxStoreItems } from '../hooks/usePreviewReduxStoreItems';
import { useWpMediaAttachmentQuery } from '../query/useWpMediaAttachmentQuery';
import { isVideoGalleryItem } from 'gallery-shared/video/videoGalleryModel';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
	AdminUiScope,
	CanvasToolbarActionButton,
	CanvasToolbarSelectionCount,
	GalleryModal,
	ItemEditCard,
	SelectionGrid,
	SelectMenuControl,
	isEventInOpenDialog,
	isEventInPopover,
	useEditorSaveSession,
} from 'editor-shell';
import EditorDialogScope from './EditorDialogScope';
import { useInvalidateGalleryBootstrap } from '../hooks/useInvalidateGalleryBootstrap';
import {
	getBoundGalleryRemoveCopy,
	getBoundGallerySummaryFromEditor,
} from '../utils/boundGalleryChromePolicy';
import { getAnimationPrimitives } from '../data/animationCatalog';
import { getMatchingPresetId } from '../components/hover-effect-builder/hoverBuilderPresets';
import {
	ControlHelp,
	describedByHelp,
} from '../components/field/kinds/ControlHelp';
import {
	countFilterTags,
	filterListNames,
	filterNameFromSuggestion,
	filterTokenSuggestions,
	formatFilterTags,
	mergeFilterTagsIntoList,
	parseFilterTags,
	stripFilterTags,
	stripOrphanFilterTags,
	stripRestPostMeta,
} from 'editor-shell/logic';
import { SchemaPreviewRow } from '../components/schema/schemaRowKinds';
import SettingsPreviewPanel from '../components/field/SettingsPreviewPanel';
import ItemEditField from '../components/gallery-item-edit-panel/ItemEditField';
import {
	Button,
	Chip,
	Menu,
	MenuItem,
	Popover,
	TextInput,
	TokenPicker,
} from 'admin-ui';
import { bulkEditRowKey } from '../utils/bulkEditRowKey';
import { GalleryPreviewTileSelectionContext } from '../context/GalleryPreviewTileSelectionContext';
import { listEditorSlot } from './editorSlotsRegistry';
import { useEditorSlot } from '../hooks/useEditorSlot';
import { useWatermarkRegistration } from '../hooks/useWatermarkRegistration';
import WatermarkActionButtonSlot from '../components/field/WatermarkActionButtonSlot';
import WpClassicCaptionEditor from '../components/field/WpClassicCaptionEditor';
import { CAPTION_EDITOR_CONTENT_STYLE } from '../components/field/captionEditorContentStyle';
import ItemHoverPresetSelect from '../components/hover-effect-builder/ItemHoverPresetSelect';
import { useModulaAiDescriptorSettingsQuery } from '../query/useModulaAiDescriptorSettingsQuery';
import { useModulaAiGenerateAltMutation } from '../query/useModulaAiGenerateAltMutation';
import { useModulaAiGenerateTitleMutation } from '../query/useModulaAiGenerateTitleMutation';
import { getModulaAiSettingsAdminUrl } from '../utils/galleryAdminUrls';
import {
	ITEM_CSS_CLASS_KEY,
	ITEM_HOVER_PRESET_KEY,
	sanitizeItemCssClass,
} from '../utils/galleryItemFields';
import { captionToPlainString } from '../utils/captionToPlainString';
import { getGalleryItemEditKind } from '../utils/galleryItemEditNavigation';
import { resolveProGateLock } from '../logic/proGateLock';
import {
	canvasToolbarBulkEditIcon,
	canvasToolbarSelectMultipleIcon,
} from '../components/preview/canvasToolbarIcons';
import {
	getGalleryBootstrapQueryKey,
	useGalleryBootstrapQuery,
} from '../query/useGalleryBootstrapQuery';

import { useGallerySettingsFormBundle } from '../form/GallerySettingsFormContext';
import { useModulaSettingsEditorConfig } from '../hooks/useModulaSettingsEditorConfig';
import { useGalleryEditorChanges } from '../hooks/useGalleryEditorChanges';
import { useImmediateGalleryAction } from '../hooks/useImmediateGalleryAction';
import {
	applyGroupedFieldWrite,
	resetGroupedFieldWrite,
} from '../logic/groupedFieldWrite';
import { useStore } from 'react-redux';
import TileToolbar, {
	TILE_SELECT_BUTTON_SELECTOR,
} from '../components/preview/TileToolbar';
import { selectedTileActions } from '../utils/selectedTileActions';
import { getCellSpanFocusAspect } from '../utils/getCellSpanFocusAspect';
import { getModulaSettingsEditorConfig } from '../config/modulaSettingsEditorConfig';
import { useGalleryItemEditSidebar } from '../context/GalleryItemEditSidebarContext';
import { usePreviewItemsPart } from '../context/PreviewItemsPartContext';
import { useGalleryPreviewAdminActionsOptional } from '../hooks/useGalleryPreviewAdminActionsOptional';

/**
 * Attach host API to `window.modula.settingsEditorHost` (idempotent).
 */
export function exposeSettingsEditorHost() {
	if (typeof window === 'undefined') {
		return;
	}

	window.modula = window.modula || {};
	window.modula.settingsEditorHost = window.modula.settingsEditorHost || {
		/*
		 * ADR 0062 part 3: the gallery host's names, which a
		 * gallery layout from Pro imports as `gallery-shared/host`; in the editor
		 * that external is this object, so the layout reads the preview's store.
		 */
		...galleryHost,
		useModulaSettingsEditorConfig,
		useGallerySettingsFormBundle,
		useGalleryBootstrapQuery,
		applyGroupedFieldWrite,
		resetGroupedFieldWrite,
		// Pro 3.0.24/25's pagination preview reads these; the markup helpers come with `galleryHost` (ticket 37).
		buildPaginationDynamicCss,
		galleryRootSelector,
		paginationFromGroupedSettings,
		useExtensionImportHost,
		createTakeoverImportModal,
		TakeoverImportDialogShell,
		previewCoreItemsToSaveMergedPayload,
		reanchorEmbeddedRowsInMergedList,
		commitPreviewCatalog,
		/* Pro still calls this name; it is preview catalog commit. */
		applyCoreItemsToPreviewStore: commitPreviewCatalog,
		getGalleryPreviewReduxStore,
		asGalleryItemList,
		stripEditorPageBreaks: asGalleryItemList,
		buildVideoRowsFromPlaylistSnaps,
		buildVideoTemplateRow,
		insertVideoRows,
		nextVideoTemplateId,
		openVideoMediaLibrary,
		resolveGalleryAdminPostId,
		buildPatchPayload,
		cloneGroupedSettings,
		serializeGroupedForServerRef,
		normalizeGroupedDefaults,
		stripRestPostMeta,
		useWatermarkPreviewSelection,
		/*
		 * Since the watermark preview moved to Pro (paid-code-to-pro 39): the
		 * canvas items it follows, the mark's attachment and the video test.
		 */
		usePreviewReduxStoreItems,
		useWpMediaAttachmentQuery,
		isVideoGalleryItem,
		useQueryClient,
		getGalleryBootstrapQueryKey,
		// The filter bar's other rules come with `galleryHost` (paid-code-to-pro 36 Q5).
		buildFilterBarDynamicCss,
		resolveFilterBarPlacements,
		resolveFilterLayoutShellClass,
		resolveFilterPositioning,
		galleryUploadPost,
		parseUploadAttachmentId,
		/*
		 * Since Lite 3.0.21 (explicit save, ADR 0059): a Pro flow adds its
		 * result as unsaved changes. Only Pro 3.0.24 or newer loads in this
		 * editor (spec decision 29), so the host offers no write of its own.
		 */
		useGalleryEditorChanges,
		importFoldersToMediaLibrary,
		importZipToMediaLibrary,
		/*
		 * Since Lite 3.0.21: an action that writes the gallery at once
		 * (Instagram, content galleries) asks to save unsaved changes first,
		 * then the editor adopts what it stored.
		 */
		useImmediateGalleryAction,
		/* No controls: Pro compiles its own admin-ui and takes the scope here. */
		GalleryModal,
		AdminUiScope,
		/*
		 * Since the hover builder's Customize moved to Pro (paid-code-to-pro
		 * 38, the `auxiliaryPanelSection` slot): its cards and menus, the
		 * builder primitives and the preset a builder plays, read from the
		 * catalog with the presets Pro registered.
		 */
		ItemEditCard,
		SelectMenuControl,
		getAnimationPrimitives,
		getMatchingPresetId,
		/*
		 * Since a gallery's own licensing settings moved to Pro (paid-code-to-pro
		 * 40): the help line a `fieldControl` entry draws under its control.
		 */
		ControlHelp,
		describedByHelp,
		/*
		 * Since the bound gallery's add path and badge moved behind the
		 * `itemsAdd` and `topBarItem` slots (paid-code-to-pro 26): the bind
		 * summary as the editor's chrome reads it, the editor's queries and
		 * save session, the preview's refetch, and the scope of a dialog
		 * drawn in a root of its own.
		 */
		getBoundGallerySummaryFromEditor,
		useQuery,
		useMutation,
		useEditorSaveSession,
		useInvalidateGalleryBootstrap,
		EditorDialogScope,
		/*
		 * Since EXIF moved to Pro (paid-code-to-pro 34): the settings preview
		 * row and panel its "What visitors see" row draws with, and the image
		 * panel's field row and text input its `imageEditSection` fields use
		 * (Pro's editor entry compiles no admin-ui).
		 */
		SchemaPreviewRow,
		SettingsPreviewPanel,
		ItemEditField,
		TextInput,
		/*
		 * Since Freeform's canvas moved to Pro (paid-code-to-pro 30, the
		 * `canvasLayout` entry's behaviour fields): the preview's store, admin
		 * actions, item sidebar and items part, the canvas toolbar and tile
		 * actions, the gesture geometry and guide, the Stacking box's button,
		 * the focus modal's cell-span aspect and the editor config.
		 */
		useStore,
		GalleryPreviewAdminActionsContext,
		useGalleryPreviewAdminActionsOptional,
		useGalleryItemEditSidebar,
		usePreviewItemsPart,
		TileToolbar,
		TILE_SELECT_BUTTON_SELECTOR,
		selectedTileActions,
		InteractionGridGuide,
		changeFreeformStacking,
		constrainFreeformPlacement,
		freeformRectangle,
		freeformSurfaceWidth,
		getCustomGridEditorDragCancelSelector,
		Button,
		getCellSpanFocusAspect,
		getModulaSettingsEditorConfig,
		/*
		 * Since the filters' settings controls moved to Pro (paid-code-to-pro
		 * 36): the chip of the filter name list and the stored tags' rules
		 * (filterTags.js, which stays Lite's: it reads and writes stored
		 * data). Pro's editor entry takes `admin-ui`, `editor-shell` and
		 * `editor-shell/logic` as this object.
		 */
		Chip,
		filterListNames,
		stripFilterTags,
		stripOrphanFilterTags,
		countFilterTags,
		/*
		 * And the image's filter chips (the image panel's filters section,
		 * paid-code-to-pro 36): the search, the tags' text and their merge
		 * into the gallery's list.
		 */
		TokenPicker,
		parseFilterTags,
		formatFilterTags,
		mergeFilterTagsIntoList,
		filterTokenSuggestions,
		filterNameFromSuggestion,
		/*
		 * And Bulk edit's filters column (`bulkEditColumn`): the footer's
		 * add / remove menus and the draft's row key.
		 */
		Menu,
		MenuItem,
		Popover,
		bulkEditRowKey,
		/*
		 * Since selection mode and Bulk edit moved to Pro (paid-code-to-pro
		 * 62, the `canvasSelection` slot): the context Lite's image panel and
		 * watermark scope read, the canvas toolbar's controls and icons, the
		 * selection grid, the editor slots Bulk edit reads (its columns, the
		 * watermark action), the caption editor, hover menu and AI actions of
		 * a row, the row's removal and fields, and the remove copy of a bound
		 * gallery. Pro's editor entry compiles its own admin-ui.
		 */
		GalleryPreviewTileSelectionContext,
		CanvasToolbarActionButton,
		CanvasToolbarSelectionCount,
		SelectionGrid,
		isEventInOpenDialog,
		isEventInPopover,
		canvasToolbarBulkEditIcon,
		canvasToolbarSelectMultipleIcon,
		listEditorSlot,
		useEditorSlot,
		useWatermarkRegistration,
		WatermarkActionButtonSlot,
		WpClassicCaptionEditor,
		CAPTION_EDITOR_CONTENT_STYLE,
		ItemHoverPresetSelect,
		useModulaAiDescriptorSettingsQuery,
		useModulaAiGenerateAltMutation,
		useModulaAiGenerateTitleMutation,
		getModulaAiSettingsAdminUrl,
		removePreviewItemAtStoreIndex,
		ITEM_CSS_CLASS_KEY,
		ITEM_HOVER_PRESET_KEY,
		sanitizeItemCssClass,
		captionToPlainString,
		getGalleryItemEditKind,
		resolveProGateLock,
		getBoundGalleryRemoveCopy,
	};
}
