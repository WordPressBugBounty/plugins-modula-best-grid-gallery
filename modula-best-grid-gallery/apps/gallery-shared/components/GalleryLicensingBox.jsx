/**
 * Creative Commons / custom license attribution under the gallery (v2 React).
 *
 * @package
 */
import { __ } from '@wordpress/i18n';
import { useSelector } from 'react-redux';
import { getLicenseEntry, resolveLicenseBoxKey } from '../utils/licensing';

export default function GalleryLicensingBox() {
	const settings = useSelector((state) => state.gallery.settings || {});
	const metadata = useSelector((state) => state.gallery.metadata || {});

	const licenseKey = resolveLicenseBoxKey(settings, metadata);
	const entry = getLicenseEntry(metadata.licenseCatalog, licenseKey);
	if (!entry) {
		return null;
	}

	const name = typeof entry.name === 'string' ? entry.name : '';
	const licenseUrl =
		typeof entry.license === 'string' ? entry.license.trim() : '';
	const imageUrl = typeof entry.image === 'string' ? entry.image.trim() : '';

	if (!licenseUrl && !name) {
		return null;
	}

	// The name is a link, so the sentence is split around its placeholder.
	const [beforeName, afterName = ''] = __(
		/* translators: %s: license name */
		'This work is licensed under the %s.',
		'modula-best-grid-gallery'
	).split('%s');

	return (
		<div className="modula-creative-commons-wrap">
			{imageUrl ? (
				<a rel="license noreferrer" href={licenseUrl} target="_blank">
					<img
						alt={
							name ||
							__(
								'Creative Commons License',
								'modula-best-grid-gallery'
							)
						}
						style={{ borderWidth: 0 }}
						src={imageUrl}
					/>
				</a>
			) : null}
			<span>
				{beforeName}
				<a rel="license noreferrer" href={licenseUrl} target="_blank">
					{name}
				</a>
				{afterName}
			</span>
		</div>
	);
}
