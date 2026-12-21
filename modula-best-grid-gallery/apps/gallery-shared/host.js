/**
 * The host surface of the visitor gallery (ADR 0062 part 3): what a gallery
 * layout compiled outside Lite imports as `gallery-shared/host`.
 *
 * Pro's visitor chunks take it as the external `window.ModulaGalleryHost`,
 * which the visitor bootstrap sets from this module before it calls an
 * outside loader, so a layout shares Lite's React, store and item components
 * instead of compiling second copies. Pro's album bundles compile this file
 * through their `gallery-shared` alias. The names are pinned (host.test.js):
 * add only what a moved layout imports, and never rename or remove one.
 *
 * @package
 */

export { useSelector } from 'react-redux';
export { default as GalleryItem } from './components/GalleryItem';
export { default as EditorPreviewPageBreakDivider } from './components/EditorPreviewPageBreakDivider';
export {
	useResponsiveColumns,
	useResponsiveGutter,
} from './hooks/useResponsiveColumns';
export { usePreviewCatalogChunks } from './hooks/usePreviewCatalogChunks';
export { galleryItemRowKey } from './utils/galleryItemIdentity';
export { resolveGalleryItemIntrinsicDimensions } from './utils/galleryItemIntrinsicDimensions';
export {
	isContentBlockGalleryItemRow,
	isEmbeddedGalleryItemRow,
} from './utils/embeddedGalleryItemKinds';
// BnB (paid-code-to-pro 30).
export { useContainerWidth } from './hooks/useContainerWidth';
export { getForcedPreviewViewport } from './utils/resolvePreviewViewport';
export { openModulaGalleryLightboxAtRoot } from './lightbox/lightboxOpenFacade';
export { galleryUsesFancyboxLightbox } from './utils/resolveGalleryItemLink';
// Story (paid-code-to-pro 30).
export { default as GalleryItemMarkup } from './components/GalleryItemMarkup';
export { default as GalleryPreviewAdminToolbarSlot } from './components/GalleryPreviewAdminToolbarSlot';
export { default as EmbeddedGalleryItem } from './components/EmbeddedGalleryItem';
export { getGalleryItemViewModel } from './utils/galleryItemViewModel';
export { mergeReactClassNameProps } from './utils/attributeUtils';
export { storySettingsToCarousel } from './utils/storySettingsToCarousel';
export {
	applyReducedMotionToCarouselOptions,
	shouldSuppressGalleryMotion,
} from './utils/reducedMotion';
export { loadFancyappsCarousel } from './layouts/loadFancyappsCarousel';
// Parallax masonry (paid-code-to-pro 30).
export { shallowEqual } from 'react-redux';
export { isParallaxOverlayOn } from './utils/settingsToConfig';
export {
	getParallaxMotionForColumns,
	PARALLAX_MOTION_PRESET_DEFAULT,
} from './utils/parallaxMasonryPresets';
export { getResponsiveValues } from './utils/helpers';
// Showcase (paid-code-to-pro 30).
export { GalleryItemTextContent } from './components/GalleryItemMarkup';
export { default as GalleryItemExpandableSocials } from './components/social/GalleryItemExpandableSocials';
export { GalleryPreviewHoverTileContext } from './context/GalleryPreviewHoverTileContext';
export { getTileLinkRenderOptions } from './utils/resolveGalleryItemLink';
export { isSettingsEditorPreview } from './utils/displayContext';
// Slider (paid-code-to-pro 30).
export { GalleryItemChromeContext } from './context/GalleryItemChromeContext';
export { resolveGalleryItemLoadedFileDimensions } from './utils/galleryItemIntrinsicDimensions';
export {
	getSliderSlideFileSize,
	readSliderSlideFullSize,
} from './utils/sliderSlideFileSize';
export {
	normalizeSliderCaptionPosition,
	sliderCaptionElementId,
} from './utils/sliderCaptionPosition';
export { default as SliderSlideCaption } from './components/SliderSlideCaption';
export { resolveSliderNavigationStep } from './utils/sliderSettingsToCarousel';
export {
	measuredSlideBoxes,
	syncSliderAdaptiveHeight,
} from './utils/sliderAdaptiveHeight';
// Video (paid-code-to-pro 30).
export {
	default as VideoGalleryPlayIcon,
	resolveVideoPlayIconAttachmentId,
	resolveVideoPlayIconCustomSrc,
} from './video/VideoGalleryPlayIcon';
export {
	normalizeVideoGalleryItems,
	resolveEffectivePlaylistPosition,
	resolvePlaylistScrollAxis,
} from './video/videoGalleryModel';
// Freeform (paid-code-to-pro 30). The geometry stays Lite's until the write seam is decided (ticket 43);
// placeFreeformLayoutSlots is Pro's presetSettings (ticket 43), which only a Lite that asks for it calls.
export {
	freeformDeviceGutter,
	freeformMetrics,
	freeformOccurrenceIds,
	freeformPaint,
	placeFreeformLayoutSlots,
	resolveFreeformComposition,
} from './utils/freeformGeometry';
export { resolveResponsiveDeviceFromWidth } from './utils/resolvePreviewViewport';
// Pagination controls (paid-code-to-pro 37): the store's page actions and the controls' markup rules.
export { useGalleryActions } from './hooks/useGalleryActions';
export {
	buildPaginationLinkItems,
	resolvePaginationNumber,
} from './utils/paginationFromSettings';
export {
	buildPaginationEdgeButtonClassName,
	buildPaginationNavClassName,
	buildPaginationPageButtonClassName,
} from './utils/paginationLegacyCssAliases';
// Filter bar (paid-code-to-pro 36 Q5, with ticket 37): the bar's rules stay with Lite's filter layout.
export { useFilterBarIsPhone } from './hooks/useFilterBarIsPhone';
export {
	FILTER_SELECT_ALL_VALUE,
	buildFilterBarContainerClasses,
	buildFilterSelectOptions,
	buildFilteringFromSettings,
	isFilterBarAllCurrent,
	isFilterBarEntryCurrent,
	isFilterBarFilterApplied,
	isFilterBarPhoneViewport,
	normalizeFilterBarEntry,
	resolveFilterBarCollapsibleActionText,
	resolveFilterBarInitialActiveFilters,
	resolveFilterSelectValue,
	shouldShowFilterSelectPlaceholder,
	shouldUseCollapsibleFilterBar,
	shouldUseFilterDropdown,
} from './utils/filterBarModel';
export {
	buildFilterImageUsageCounts,
	countFilterableGalleryImages,
	formatFilterCountToken,
	resolveFilterBarUsageCounts,
} from './utils/filterImageUsageCounts';
export { flexAlignValue } from './utils/buildFilterBarDynamicCss';
export { FILTERS_PREVIEW_BAR_CLASS } from './filters-preview/filtersPreviewBarClass';
