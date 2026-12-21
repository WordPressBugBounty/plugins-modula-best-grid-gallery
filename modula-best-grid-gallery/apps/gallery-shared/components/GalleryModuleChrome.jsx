/**
 * The components a gallery's modules put above or below its layout
 * (`chrome`, ADR 0062 part 3; ticket 33: Pro's Download all button). Each one
 * renders on its own: one that throws draws nothing and is reported once.
 *
 * @package
 */
import { Component } from '@wordpress/element';
import {
	galleryModuleChrome,
	reportModuleChromeFailure,
} from '../modules/galleryModuleHooks';

class ModuleChromeBoundary extends Component {
	constructor(props) {
		super(props);
		this.state = { failed: false };
	}

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch(error) {
		reportModuleChromeFailure(error);
	}

	render() {
		return this.state.failed ? null : this.props.children;
	}
}

/**
 * @param {Object}   props
 * @param {Object[]} props.modules The gallery's modules, fixed at mount.
 * @param {string}   props.slot    `aboveGallery` or `belowGallery`.
 * @param {Object}   props.context `{ settings, galleryId, editorPreview, type }`.
 * @return {import('react').JSX.Element[]} The modules' components for the place.
 */
export default function GalleryModuleChrome({ modules, slot, context }) {
	return galleryModuleChrome(modules, slot).map((ChromeComponent, index) => (
		<ModuleChromeBoundary key={index}>
			<ChromeComponent {...context} />
		</ModuleChromeBoundary>
	));
}

/**
 * A module's filter bar (`filterBar`, ticket 36 Q5): one that throws draws
 * nothing and is reported once.
 *
 * @param {Object}   props
 * @param {Function} props.Bar     The module's bar.
 * @param {Object}   props.context The bar's props.
 * @return {import('react').JSX.Element} The bar.
 */
export function GalleryModuleFilterBar({ Bar, context }) {
	return (
		<ModuleChromeBoundary>
			<Bar {...context} />
		</ModuleChromeBoundary>
	);
}
