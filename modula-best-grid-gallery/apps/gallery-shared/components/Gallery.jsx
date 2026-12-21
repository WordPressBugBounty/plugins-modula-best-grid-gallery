/**
 * Modula Gallery - Top-level component
 * Renders layout by config.type in its filter layout, and its modules' filter
 * bar and chrome (Pro's filter bar and pagination controls).
 * Same wrapper id/classes as PHP shortcode.
 *
 * @package
 */

import {
	lazy,
	Suspense,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { useSelector, shallowEqual } from 'react-redux';
import { GalleryPreviewEagerLayoutsContext } from '../context/GalleryPreviewEagerLayoutsContext';
import { getLayoutLoader, resolveGalleryLayoutType } from '../layouts';
import GalleryDynamicStyle from './GalleryDynamicStyle';
import { useModulaGalleryLightbox } from '../lightbox/lightboxOpenFacade';
import { useGalleryLightboxOpener } from '../lightbox/useGalleryLightboxOpener';
import {
	clearLightboxCatalogCache,
	resolveLightboxItemsForOpen,
} from '../lightbox/resolveLightboxItems';
import { useGalleryImageLoaded } from '../hooks/useGalleryImageLoaded';
import { useGalleryInView } from '../hooks/useGalleryInView';
import { galleryModules } from '../modules/galleryModules';
import GalleryModuleChrome, {
	GalleryModuleFilterBar,
} from './GalleryModuleChrome';
import {
	moduleFilterBar,
	useGalleryModuleHooks,
} from '../modules/galleryModuleHooks';
import { useGalleryRootClasses } from '../hooks/useGalleryRootClasses';
import { useGalleryEntrance } from '../hooks/useGalleryEntrance';
import { useGalleryMotionAllowed } from '../hooks/useGalleryMotionAllowed';
import { useHoverPointer } from '../hooks/useHoverPointer';
import { useLayoutMotion } from '../hooks/useLayoutMotion';
import {
	DEFAULT_GALLERY_TYPE,
	isGalleryTypeWithoutFilters,
} from '../constants/galleryLayoutDefaults';
import GalleryTitle from './GalleryTitle';
import GalleryChunkLoadingFallback from './GalleryChunkLoadingFallback';
import VisitorEditGalleryLink from './VisitorEditGalleryLink';
import { selectGalleryShellState } from '../store/selectors/galleryShellSelectors';
import { shouldHideVisitorChrome } from '../utils/displayContext';
import {
	resolveFilterBarPlacements,
	resolveFilterLayoutPreviewViewport,
	resolveFilterLayoutShellClass,
	resolveFilterPositioning,
} from '../utils/filterBarModel';

const LazyGalleryLicensingBox = lazy(() => import('./GalleryLicensingBox'));

/**
 * @param {{ layoutType: string, EagerLayout: import('react').ComponentType|null }} props
 */
function GalleryLayout({ layoutType, EagerLayout }) {
	const LazyLayout = useMemo(() => {
		const load = getLayoutLoader(layoutType);
		return lazy(load);
	}, [layoutType]);

	if (EagerLayout) {
		return <EagerLayout />;
	}

	return (
		<Suspense fallback={<GalleryChunkLoadingFallback />}>
			<LazyLayout />
		</Suspense>
	);
}

export default function Gallery() {
	const eagerLayoutMap = useContext(GalleryPreviewEagerLayoutsContext);
	const {
		config,
		settings,
		metadata,
		galleryId,
		fetchFunction,
		filtering,
		pagination,
		displayItems,
		items,
		originalItems,
		filteredItems,
	} = useSelector(selectGalleryShellState, shallowEqual);
	const hideVisitorChrome = shouldHideVisitorChrome(metadata);

	const rawType = config?.type || DEFAULT_GALLERY_TYPE;
	const layoutType = resolveGalleryLayoutType(config);
	const skipFilters = isGalleryTypeWithoutFilters(rawType);

	const lightboxResolveArgsRef = useRef({});
	lightboxResolveArgsRef.current = {
		settings,
		displayItems,
		items,
		originalItems,
		filteredItems,
		fetchFunction,
		galleryId,
		activeFilters: filtering?.activeFilters || [],
		totalItems: pagination?.totalItems,
		shuffleSeed: metadata?.shuffleSeed,
	};

	const resolveLightboxItems = useMemo(
		() => () => resolveLightboxItemsForOpen(lightboxResolveArgsRef.current),
		[]
	);

	useEffect(() => {
		return () => {
			clearLightboxCatalogCache(galleryId);
		};
	}, [galleryId]);

	const catalogItems = originalItems?.length ? originalItems : items;
	const lightboxHostRef = useModulaGalleryLightbox(config, {
		enabled: !hideVisitorChrome,
		items: displayItems,
		settings,
		resolveItems: resolveLightboxItems,
		catalogItems,
	});
	const openLightbox = useGalleryLightboxOpener(lightboxHostRef, config, {
		enabled: !hideVisitorChrome,
		items: displayItems,
		settings,
		resolveItems: resolveLightboxItems,
		catalogItems,
	});
	useGalleryInView(lightboxHostRef, !!config?.inView && !hideVisitorChrome);
	useGalleryImageLoaded(lightboxHostRef, !hideVisitorChrome);
	// The modules' hooks are fixed at mount (ADR 0062 part 3), so the hook order never changes.
	const [mountedModules] = useState(() => galleryModules(galleryId));
	const chromeContext = {
		settings,
		galleryId,
		editorPreview: hideVisitorChrome,
		type: rawType,
	};
	useGalleryModuleHooks(mountedModules, {
		settings,
		galleryId,
		editorPreview: hideVisitorChrome,
		rootRef: lightboxHostRef,
		type: rawType,
		openLightbox,
	});
	const motionAllowed = useGalleryMotionAllowed(settings, config, metadata);
	useGalleryRootClasses(lightboxHostRef, config, metadata, motionAllowed);
	useGalleryEntrance(lightboxHostRef, settings, metadata, motionAllowed);
	useHoverPointer(lightboxHostRef, motionAllowed);
	useLayoutMotion(lightboxHostRef, settings, config, motionAllowed);

	// The bar is a module's (Pro's filters): live at the visitor, static on the
	// settings editor's canvas (Lite ticket 96). Without one, no room is kept.
	const ModuleFilterBar = moduleFilterBar(mountedModules);
	const showFilters =
		!skipFilters && filtering.enabled && ModuleFilterBar !== null;
	const filterBarContext = {
		...chromeContext,
		previewViewport: config?.previewViewport,
		items,
		surface: 'gallery',
	};
	const placedFilterBar = showFilters ? (
		<GalleryModuleFilterBar
			Bar={ModuleFilterBar}
			context={filterBarContext}
		/>
	) : null;
	const filterPositioning = resolveFilterPositioning(config, settings);
	const filterPlacements = resolveFilterBarPlacements(filterPositioning);
	const filterLayoutShellClass = resolveFilterLayoutShellClass(
		filterPositioning,
		showFilters
	);
	// Only the settings editor forces a device; none at the visitor.
	const filterLayoutViewport = resolveFilterLayoutPreviewViewport(
		config?.previewViewport
	);

	return (
		<div
			ref={lightboxHostRef}
			className="modula-gallery-react-host"
			style={{ display: 'contents' }}
		>
			<GalleryDynamicStyle />
			<VisitorEditGalleryLink />
			<GalleryTitle />
			<GalleryModuleChrome
				modules={mountedModules}
				slot="aboveGallery"
				context={chromeContext}
			/>
			<div
				className={filterLayoutShellClass}
				data-preview-viewport={filterLayoutViewport}
			>
				{filterPlacements.before ? placedFilterBar : null}
				<GalleryLayout
					layoutType={layoutType}
					EagerLayout={eagerLayoutMap?.[layoutType] ?? null}
				/>
				{filterPlacements.after ? placedFilterBar : null}
			</div>
			{/* Pages and their controls are Pro's pagination module, below the gallery (paid-code-to-pro 37). */}
			<GalleryModuleChrome
				modules={mountedModules}
				slot="belowGallery"
				context={chromeContext}
			/>
			{!hideVisitorChrome && (
				<Suspense fallback={null}>
					<LazyGalleryLicensingBox />
				</Suspense>
			)}
			<VisitorEditGalleryLink />
		</div>
	);
}
