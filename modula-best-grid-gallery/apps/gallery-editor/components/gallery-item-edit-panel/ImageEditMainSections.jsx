/**
 * Image edit panel — the sections Pro adds to the main column
 * (`imageEditSection` entries with `placement: 'main'`, such as the image's
 * filters, paid-code-to-pro 36), each as a card after the link. Without Pro
 * there are none.
 */
import { ItemEditCard } from 'editor-shell';
import { useEditorSlot } from '../../hooks/useEditorSlot';

/**
 * @param {Object}  props
 * @param {Object}  props.form         The panel's form.
 * @param {Object}  props.item         The image's row.
 * @param {number}  props.attachmentId
 * @param {Object}  props.settings     The gallery's grouped settings form values.
 * @param {boolean} props.onStorage    The image's file is on storage.
 */
export default function ImageEditMainSections({
	form,
	item,
	attachmentId,
	settings,
	onStorage,
}) {
	const sectionContext = { item, attachmentId, form, settings, onStorage };
	const sections = useEditorSlot('imageEditSection').filter(
		(entry) =>
			entry.placement === 'main' &&
			(!entry.isShown || entry.isShown(sectionContext))
	);
	return sections.map((entry) => (
		<ItemEditCard key={entry.id}>{entry.render(sectionContext)}</ItemEditCard>
	));
}
