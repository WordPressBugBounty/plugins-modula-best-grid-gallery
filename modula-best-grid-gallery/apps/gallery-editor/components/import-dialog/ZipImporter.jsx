/**
 * Hidden wp.Uploader for .zip → importZipToMediaLibrary (the canvas Add
 * menu's ZIP import, free since paid-code-to-pro 07). The archive and the
 * extracted images are stored at once, like an upload; the images join the
 * gallery editor as an unsaved change (ADR 0059).
 * Requires `media-upload` + global `wp.Uploader`, `jQuery`.
 */
import {
	forwardRef,
	useEffect,
	useImperativeHandle,
	useRef,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	importZipToMediaLibrary,
	parseUploadAttachmentId,
} from '../../api/galleryUploadApi';
import { useGalleryEditorChanges } from '../../hooks/useGalleryEditorChanges';

/**
 * @typedef {{ openFileDialog: () => void }} ZipImporterHandle
 */

/**
 * @param {{
 *   galleryId: number,
 *   uploadPosition: string,
 *   deleteAfterUpload: boolean,
 *   onBusy: (busy: boolean) => void,
 *   onStatus: (message: string) => void,
 *   onSuccess: () => void,
 *   onError: (message: string) => void,
 * }} props
 * @param {import('@wordpress/element').Ref<ZipImporterHandle>} ref
 */
function ZipImporter(
	{
		galleryId,
		uploadPosition,
		deleteAfterUpload,
		onBusy,
		onStatus,
		onSuccess,
		onError,
	},
	ref
) {
	const browseRef = useRef(null);
	const containerRef = useRef(null);
	const galleryIdRef = useRef(galleryId);
	const uploadPositionRef = useRef(uploadPosition);
	const deleteRef = useRef(deleteAfterUpload);
	const onBusyRef = useRef(onBusy);
	const onStatusRef = useRef(onStatus);
	const onSuccessRef = useRef(onSuccess);
	const onErrorRef = useRef(onError);
	const { addAttachments } = useGalleryEditorChanges();
	const addAttachmentsRef = useRef(addAttachments);

	// The uploader binds once; its handlers read the latest props.
	useEffect(() => {
		galleryIdRef.current = galleryId;
		uploadPositionRef.current = uploadPosition;
		deleteRef.current = deleteAfterUpload;
		onBusyRef.current = onBusy;
		onStatusRef.current = onStatus;
		onSuccessRef.current = onSuccess;
		onErrorRef.current = onError;
		addAttachmentsRef.current = addAttachments;
	});

	useImperativeHandle(ref, () => ({
		openFileDialog: () => {
			const el = browseRef.current;
			if (el instanceof HTMLElement) {
				el.click();
			}
		},
	}));

	useEffect(() => {
		const Uploader = window.wp?.Uploader;
		const jQuery = window.jQuery;
		if (!Uploader || !jQuery) {
			return undefined;
		}
		const browseEl = browseRef.current;
		const containerEl = containerRef.current;
		if (!browseEl || !containerEl) {
			return undefined;
		}
		// eslint-disable-next-line new-cap
		const uploader = new Uploader({
			browser: jQuery(browseEl),
			container: jQuery(containerEl),
			params: {
				type: 'modula-gallery',
				action: 'modula_upload_zip',
				short: true,
			},
		});

		const phaseLabels = {
			unzip: __('Extracting archive…', 'modula-best-grid-gallery'),
			paths: __('Validating folders…', 'modula-best-grid-gallery'),
			files: __('Finding image files…', 'modula-best-grid-gallery'),
			import: __('Importing images…', 'modula-best-grid-gallery'),
		};

		const onFileUploaded = async (_up, file, info) => {
			onBusyRef.current(true);
			try {
				const id = parseUploadAttachmentId(info.response);
				if (!id) {
					throw new Error(
						__(
							'Invalid upload response.',
							'modula-best-grid-gallery'
						)
					);
				}
				const ids = await importZipToMediaLibrary(
					galleryIdRef.current,
					id,
					{
						deleteFiles: deleteRef.current,
						onPhase: (phase) => {
							onStatusRef.current(phaseLabels[phase] || '');
						},
						onImportProgress: (c, t) => {
							onStatusRef.current(`${c} / ${t}`);
						},
					}
				);
				await addAttachmentsRef.current(ids, {
					position:
						uploadPositionRef.current === 'start' ? 'start' : 'end',
					// Just imported: a bound gallery files them on its bind target with no question.
					newFiles: true,
				});
				onSuccessRef.current();
			} catch (e) {
				const msg =
					e?.message ||
					(typeof e === 'string'
						? e
						: __('ZIP import failed.', 'modula-best-grid-gallery'));
				onErrorRef.current(msg);
			} finally {
				onBusyRef.current(false);
			}
		};

		const onPluploadError = (_up, err) => {
			onErrorRef.current(
				err?.message || __('Upload failed.', 'modula-best-grid-gallery')
			);
			onBusyRef.current(false);
		};

		uploader.uploader.bind('FileUploaded', onFileUploaded);
		uploader.uploader.bind('Error', onPluploadError);

		return () => {
			uploader.uploader.unbind('FileUploaded', onFileUploaded);
			uploader.uploader.unbind('Error', onPluploadError);
			if (typeof uploader.uploader.destroy === 'function') {
				uploader.uploader.destroy();
			}
		};
	}, []);

	return (
		<div className="modula-takeover-zip-importer" aria-hidden="true">
			<div
				ref={containerRef}
				className="modula-takeover-zip-importer__container"
			/>
			<button
				type="button"
				ref={browseRef}
				className="modula-takeover-zip-importer__browse"
			>
				zip
			</button>
		</div>
	);
}

const ForwardedZipImporter = forwardRef(ZipImporter);
ForwardedZipImporter.displayName = 'ZipImporter';
export default ForwardedZipImporter;
