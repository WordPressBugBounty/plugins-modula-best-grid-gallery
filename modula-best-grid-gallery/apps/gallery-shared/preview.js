/**
 * Public settings-editor preview surface for `gallery-shared`.
 * Import from `gallery-shared/preview` in gallery-editor and the Pro albums editor.
 * The lightbox preview panel is code-split: editors import it lazily from
 * `gallery-shared/lightbox/LightboxPreviewPanel`.
 *
 * @package
 */

export { default as Gallery } from './components/Gallery';
export { default as TileTrashButton } from './components/TileTrashButton';
export {
	createPreviewStore,
	setPreviewGalleryMetadata,
	updatePreviewStore,
} from './utils/previewStoreFactory';
export { commitPreviewCatalog } from './utils/commitPreviewCatalog';
export { getLayoutPolicy } from './utils/getLayoutPolicy';
export { requestEntranceReplay } from './motion/entranceReplay';
export { resolveGalleryHoverBuilder } from './motion/motionRuntime';
export { useHoverPointer } from './hooks/useHoverPointer';
export { useTileEntrance } from './hooks/useTileEntrance';
export * from './context/GalleryPreviewEagerLayoutsContext';
export * from './context/GalleryPreviewAdminActionsContext';
export * from './context/GalleryPreviewHoverTileContext';
export * from './context/GalleryPreviewCustomGridScaleContext';
export * from './layouts/eagerLayouts';
export {
	default as SliderSlideCaption,
	SliderSlideCaptionScrim,
} from './components/SliderSlideCaption';
export { sliderSettingsToCarousel } from './utils/sliderSettingsToCarousel';
export {
	constrainFreeformPlacement,
	changeFreeformStacking,
	freeformOccurrenceIds,
	freeformRectangle,
	freeformSurfaceWidth,
	resolveFreeformComposition,
} from './utils/freeformGeometry';
export { default as InteractionGridGuide } from './components/InteractionGridGuide';
export { getCustomGridEditorDragCancelSelector } from './utils/customGridEditorDrag';
export * from './layouts/template/templateDefinitions';
export {
	DEFAULT_GALLERY_TYPE,
	DEFAULT_MASONRY_GRID_TYPE,
	GALLERY_TYPE_CHOICE_STAMPS,
} from './constants/galleryLayoutDefaults';
export * from './utils/galleryItemIdentity';
export * from './utils/embeddedGalleryItemKinds';
export { canRemovePreviewItemFromTile } from './utils/galleryPreviewItemRemoval';
export * from './video/videoGalleryModel';
export * from './utils/uniformGridColumns';
export * from './utils/uniformGridTileAspect';
export * from './utils/creativeGalleryItemFocusAspect';
export * from './utils/customGridTileImageFit';
export * from './utils/customGridLayout';
export * from './utils/customGridEditorPagedLayout';
export * from './utils/repackCustomGridPreviewItems';
export * from './utils/resolveGalleryWidthCss';
export * from './utils/resolveGalleryAlignmentCss';
export * from './utils/resolveVideoMaxHeightCss';
export * from './utils/paginationFromSettings';
export * from './utils/paginationLegacyCssAliases';
export * from './utils/buildPaginationDynamicCss';
export * from './utils/galleryRootSelector';
export * from './utils/buildFilterBarDynamicCss';
export * from './utils/themeInheritControls';
export * from './utils/filterBarModel';
export * from './utils/filterImageUsageCounts';
export { default as FiltersPreviewPanel } from './filters-preview/FiltersPreviewPanel';
export { FILTERS_PREVIEW_BAR_CLASS } from './filters-preview/filtersPreviewBarClass';
export { moduleFilterBar } from './modules/galleryModuleHooks';
export { galleryModules } from './modules/galleryModules';
export * from './utils/contentBlockContrast';
export * from './utils/contentBlockBackground';
export * from './utils/contentBlockLayout';
export * from './utils/contentBlockTileOverflow';
export * from './utils/collectGalleryImageRowsForLightboxPreview';
export * from './utils/buildLightboxPreviewSlides';
export * from './utils/lightboxSettingsToLightboxOpts';
export * from './lightbox/lightboxPreviewLivePatch';
export * from './lightbox/lightboxOpenFacade.session';
export * from './utils/galleryItemImage';
export * from './components/social/ModulaSocialIcons';
export { licenseRenewHref } from './utils/licenseRenewHref';
