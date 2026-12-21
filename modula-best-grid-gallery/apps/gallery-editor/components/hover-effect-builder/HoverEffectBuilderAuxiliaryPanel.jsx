/**
 * Hover effect builder body for the takeover auxiliary column.
 * Shell chrome (`AuxiliaryPanel`) is provided by the host; this is domain content only.
 * No duplicate panel head — nested sidebar already titles “Hover effect”.
 *
 * Customize (layers, Move together, motion, Preset JSON) is Pro's: it fills
 * the `auxiliaryPanelSection` editor slot for `hoverEffectBuilder` (ADR 0062
 * part 5, paid-code-to-pro 38). Without an entry Lite shows the upsell card,
 * or nothing for a Pro too old to register one.
 */
import { editorCaptionsAreBelowImage } from '../../utils/editorCaptionsAreBelowImage';
import { Fragment, useEffect } from '@wordpress/element';
import '../../styles/takeover/preview/_hover-effect-builder.scss';
import { __ } from '@wordpress/i18n';
import { useGallerySettingsFormBundle } from '../../form/GallerySettingsFormContext';
import { useHoverEffectBuilder } from '../../context/HoverEffectBuilderContext';
import { useModulaSettingsEditorConfig } from '../../hooks/useModulaSettingsEditorConfig';
import { useEditorSlot } from '../../hooks/useEditorSlot';
import HoverBuilderCanvasModeNav from './HoverBuilderCanvasModeNav';
import HoverBuilderBelowImageNotice from './HoverBuilderBelowImageNotice';
import { AdminUiScope, ItemEditCard } from 'editor-shell';
import LiteUpsellCard from '../upsell/LiteUpsellCard';
import { resolveProCoreUpsell } from '../../logic/liteUpsell';

/** This panel's kind among the `auxiliaryPanelSection` entries. */
const PANEL_KIND = 'hoverEffectBuilder';

/**
 * The context an `auxiliaryPanelSection` entry of this panel renders with.
 *
 * @typedef {Object} HoverBuilderSectionContext
 * @property {Object}                    form                  The gallery settings form.
 * @property {boolean}                   buildMode             The canvas is on Build (or has no Build/Preview chrome).
 * @property {string}                    selectedTarget        The layer being edited: `card`, `title`, `caption` or `social`.
 * @property {(id: string) => void}      setSelectedTarget     Selects a layer.
 * @property {string[]}                  linkedOverlaySlots    Layers that move together on the canvas.
 * @property {(ids: string[]) => void}   setLinkedOverlaySlots Sets them.
 * @property {boolean}                   captionBelowImage     Titles and captions render below the image.
 * @property {Object|undefined}          captions              `captions` settings.
 * @property {Object|undefined}          social                `social` settings.
 * @property {Object|undefined}          hover                 `hover` settings.
 */

/**
 * @param {Object}  props
 * @param {boolean} [props.showCanvasChrome] Build/Preview tabs (needs live preview card).
 */
export default function HoverEffectBuilderAuxiliaryPanel({
	showCanvasChrome = false,
}) {
	const { form } = useGallerySettingsFormBundle();
	const config = useModulaSettingsEditorConfig();
	const {
		selectedTarget,
		setSelectedTarget,
		builderViewMode,
		setBuilderViewMode,
		linkedOverlaySlots,
		setLinkedOverlaySlots,
	} = useHoverEffectBuilder();
	const sections = useEditorSlot('auxiliaryPanelSection').filter(
		(entry) => entry.panel === PANEL_KIND
	);
	const buildMode = !showCanvasChrome || builderViewMode === 'build';
	const previewMode = showCanvasChrome && builderViewMode === 'preview';

	// The canvas opens on Build each time the builder opens.
	useEffect(() => {
		setBuilderViewMode('build');
	}, [setBuilderViewMode]);

	// Pro's section or none: there is no upsell in Pro (`resolveProCoreUpsell`).
	const liteUpsell =
		sections.length === 0
			? resolveProCoreUpsell(
					{
						needsProMessage: __(
							'Install and activate Modula Pro to unlock full hover customization and advanced controls.',
							'modula-best-grid-gallery'
						),
						ctaLabel: __('Get Pro', 'modula-best-grid-gallery'),
						pricingQuery:
							'utm_source=upsell&utm_medium=gallery-editor&utm_campaign=hover-effects',
					},
					config
				)
			: null;

	return (
		<form.Subscribe
			selector={(s) => ({
				captions: s.values?.captions,
				galleryType: s.values?.general?.type,
				social: s.values?.social,
				hover: s.values?.hover,
			})}
		>
			{({ captions, galleryType, social, hover }) => {
				/** @type {HoverBuilderSectionContext} */
				const sectionContext = {
					form,
					buildMode,
					selectedTarget,
					setSelectedTarget,
					linkedOverlaySlots: Array.isArray(linkedOverlaySlots)
						? linkedOverlaySlots
						: [],
					setLinkedOverlaySlots,
					captionBelowImage: editorCaptionsAreBelowImage(
						captions,
						galleryType
					),
					captions,
					social,
					hover,
				};

				// One admin-ui scope for the whole column: the auxiliary column
				// sits outside the sidebar's, and the cards take its tokens.
				return (
					<AdminUiScope>
						<div
							className="modula-gallery-takeover__reorder-panel modula-gallery-takeover__reorder-panel--hover-builder"
							role="region"
							aria-label={__(
								'Hover effect builder',
								'modula-best-grid-gallery'
							)}
						>
							<div className="modula-gallery-takeover__reorder-body modula-gallery-takeover__hover-builder-body">
								<HoverBuilderBelowImageNotice
									captions={captions}
									galleryType={galleryType}
									compact
									className="modula-gallery-takeover__hover-builder-below-image-notice--sidebar"
								/>
								{showCanvasChrome ? (
									<>
										<HoverBuilderCanvasModeNav
											previewMode={previewMode}
											setBuilderViewMode={
												setBuilderViewMode
											}
										/>
										{previewMode ? (
											<p className="modula-gallery-takeover__hover-builder-hint">
												{__(
													'Switch to Build to edit layers, motion, and preset import.',
													'modula-best-grid-gallery'
												)}
											</p>
										) : null}
									</>
								) : null}
								{sections.map((entry) => (
									<Fragment key={entry.id}>
										{entry.render(sectionContext)}
									</Fragment>
								))}
								{liteUpsell ? (
									<ItemEditCard
										title={__(
											'Customize',
											'modula-best-grid-gallery'
										)}
									>
										<LiteUpsellCard
											upsell={liteUpsell}
											variant="section"
										/>
									</ItemEditCard>
								) : null}
							</div>
						</div>
					</AdminUiScope>
				);
			}}
		</form.Subscribe>
	);
}
