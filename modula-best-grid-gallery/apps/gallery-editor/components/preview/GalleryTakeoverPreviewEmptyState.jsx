import { __ } from '@wordpress/i18n';
import { CanvasEmptyState } from 'editor-shell';
import { useModulaSettingsEditorConfig } from '../../hooks/useModulaSettingsEditorConfig';
import {
	getBoundGallerySummaryFromEditor,
	resolveBoundGalleryAddPolicy,
} from '../../utils/boundGalleryChromePolicy';

/**
 * Centered empty state shown when the gallery has nothing to paint yet:
 * "No images yet" with a button that runs the toolbar's primary Add. The
 * button's label comes from the add policy that picks that action, so it says
 * "Add images" only where the click adds images. A bound gallery also says
 * where its images come from, with a link to the folder where it has one.
 *
 * @param {{ galleryType?: string }} props
 */
export default function GalleryTakeoverPreviewEmptyState({ galleryType = '' }) {
	const config = useModulaSettingsEditorConfig();
	if (galleryType === 'video') {
		return (
			<CanvasEmptyState
				message={__(
					'No videos in this gallery yet.',
					'modula-best-grid-gallery'
				)}
				hint={__(
					'Use Add New → Video to import a clip or playlist.',
					'modula-best-grid-gallery'
				)}
			/>
		);
	}

	const { emptyState } = resolveBoundGalleryAddPolicy(
		getBoundGallerySummaryFromEditor(config)
	);
	const hint = emptyState.linkUrl ? (
		<>
			{emptyState.hint}{' '}
			<a href={emptyState.linkUrl} target="_blank" rel="noreferrer">
				{emptyState.linkLabel}
			</a>
		</>
	) : (
		emptyState.hint
	);

	return (
		<CanvasEmptyState
			message={__('No images yet', 'modula-best-grid-gallery')}
			hint={hint}
			actionLabel={emptyState.actionLabel}
		/>
	);
}
