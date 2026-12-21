/**
 * The preview of a gallery type the layout script cannot draw: every photo as a
 * thumbnail, placed by CSS alone.
 *
 * @param {Object}        props
 * @param {Array<Object>} props.images Gallery items, as the REST API returns them.
 */
const ModulaThumbnails = ({ images }) => (
	<div className="modula-block-preview--images">
		{images
			.filter((img) => img.id)
			.map((img) => {
				const src =
					'1' === img.video_template ? img.video_thumbnail : img.src;

				return (
					<div className="modula-preview-image-wrap" key={img.id}>
						{src && <img src={src} alt={img.alt || ''} />}
					</div>
				);
			})}
	</div>
);

export default ModulaThumbnails;
