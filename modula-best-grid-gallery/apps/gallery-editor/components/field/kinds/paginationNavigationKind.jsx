import { useStore } from '@tanstack/react-form';
import { useGallerySettingsFormBundle } from '../../../form/GallerySettingsFormContext';
import { isInfiniteScrollAvailableForSettings } from 'gallery-shared/utils/paginationFromSettings';
import { paginationNavigationOptions } from '../../../logic/paginationNavigation';
import { renderSegmentedEnumKind } from './segmentedEnumKind';

/**
 * @param {import('../fieldControlKinds').FieldControlContext} ctx
 */
export function renderPaginationNavigationKind(ctx) {
	return <PaginationNavigationControl {...ctx} />;
}

/**
 * Pagination's Navigation segmented control (Page numbers | Load more |
 * Infinite scroll). A component, not a render function, because the
 * Infinite scroll option follows the gallery's type: it is offered only where
 * the type can append items. The write goes through the row (the
 * `pagination.navigation` coupling writes the stored flags).
 *
 * @param {import('../fieldControlKinds').FieldControlContext} props
 */
function PaginationNavigationControl(props) {
	const { form } = useGallerySettingsFormBundle();
	const infiniteScrollAvailable = useStore(form.store, (state) =>
		isInfiniteScrollAvailableForSettings(state.values)
	);
	const options = Array.isArray(props.control.options)
		? props.control.options
		: [];
	return renderSegmentedEnumKind({
		...props,
		control: {
			...props.control,
			options: paginationNavigationOptions(
				options,
				infiniteScrollAvailable
			),
		},
	});
}
