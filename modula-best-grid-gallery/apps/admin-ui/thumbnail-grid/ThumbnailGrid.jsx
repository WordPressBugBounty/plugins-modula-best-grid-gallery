import { Children } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Checkbox } from '../checkbox/Checkbox';
import { PlayIcon } from '../icons/icons';

/**
 * A tile (the Content page's photos pane, Content artboard): the thumbnail,
 * or a placeholder when there is none, and the name under it. A video
 * carries a play mark named "Video". A tile that is not a photo (a content
 * block) can be painted with a fill colour over or instead of the image,
 * carry a short text in a given ink, and name its kind with a mark. The
 * image is decorative and the name says what it is. A tile can write a short
 * state on its frame (a `notice`, such as "Unavailable" for a missing file).
 *
 * Read-only by default. With `onSelectedChange` it is picked with a checkbox
 * named `selectLabel` in its corner (shown on hover, on focus, when selected
 * and while the grid is `selecting`) or a click on its thumbnail; with
 * `onDragStart` it can be dragged.
 *
 * @param {Object}                    props
 * @param {string}                    props.name               Shown under the thumbnail.
 * @param {string}                    [props.image]            Thumbnail URL.
 * @param {boolean}                   [props.video]            Draws the play mark.
 * @param {string}                    [props.fill]             CSS colour painted over the image, or alone.
 * @param {string}                    [props.text]             Plain text written on the tile (never HTML).
 * @param {string}                    [props.textColor]        The text's CSS colour.
 * @param {string}                    [props.mark]             The tile's kind: names the mark in its corner (like "Video").
 * @param {import('react').ReactNode} [props.markIcon]         The mark's decorative icon.
 * @param {string}                    [props.notice]           A short state written on the frame, read with the name.
 * @param {string}                    [props.className]
 * @param {boolean}                   [props.selected]         Picked (with `onSelectedChange`).
 * @param {Function}                  [props.onSelectedChange] Makes the tile selectable; receives the next state.
 * @param {string}                    [props.selectLabel]      The checkbox's name ("Select Pier").
 * @param {Function}                  [props.onDragStart]      Makes the tile draggable; receives the drag event.
 * @param {Function}                  [props.onDragEnd]
 */
export function ThumbnailTile({
	name,
	image = '',
	video = false,
	fill = '',
	text = '',
	textColor = '',
	mark = '',
	markIcon = null,
	notice = '',
	className = '',
	selected = false,
	onSelectedChange,
	selectLabel = '',
	onDragStart,
	onDragEnd,
}) {
	const isPainted = '' !== image || '' !== fill;
	const isSelectable = 'function' === typeof onSelectedChange;
	const isDraggable = 'function' === typeof onDragStart;
	return (
		<div
			className={[
				'modula-admin-thumbnail-tile',
				isSelectable ? 'is-selectable' : '',
				isSelectable && selected ? 'is-selected' : '',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			draggable={isDraggable ? true : undefined}
			onDragStart={isDraggable ? onDragStart : undefined}
			onDragEnd={isDraggable ? onDragEnd : undefined}
		>
			{isSelectable ? (
				<Checkbox
					className="modula-admin-thumbnail-tile__select"
					checked={selected}
					aria-label={selectLabel}
					onChange={onSelectedChange}
				/>
			) : null}
			{/* The checkbox is the control; a click on the thumbnail is a pointer shortcut to it. */}
			{/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
			<span
				className="modula-admin-thumbnail-tile__frame"
				onClick={
					isSelectable ? () => onSelectedChange(!selected) : undefined
				}
			>
				{'' !== image ? (
					<img src={image} alt="" loading="lazy" />
				) : null}
				{'' !== fill ? (
					<span
						className="modula-admin-thumbnail-tile__fill"
						style={{ backgroundColor: fill }}
						aria-hidden="true"
					/>
				) : null}
				{isPainted ? null : (
					<span
						className="modula-admin-thumbnail-tile__placeholder"
						aria-hidden="true"
					/>
				)}
				{'' !== notice ? (
					<span className="modula-admin-thumbnail-tile__notice">
						{notice}
					</span>
				) : null}
				{'' !== text ? (
					<span
						className="modula-admin-thumbnail-tile__text"
						style={'' !== textColor ? { color: textColor } : null}
					>
						{text}
					</span>
				) : null}
				{'' !== mark ? (
					<span
						className="modula-admin-thumbnail-tile__mark"
						role="img"
						aria-label={mark}
					>
						{markIcon}
					</span>
				) : null}
				{video ? (
					<span
						className="modula-admin-thumbnail-tile__play"
						role="img"
						aria-label={__('Video', 'modula-best-grid-gallery')}
					>
						<PlayIcon />
					</span>
				) : null}
			</span>
			<span className="modula-admin-thumbnail-tile__name">{name}</span>
		</div>
	);
}

/**
 * Thumbnail tiles in an auto-filling grid, as a named list.
 *
 * @param {Object}                    props
 * @param {string}                    props.label       Accessible name of the list.
 * @param {import('react').ReactNode} props.children    `ThumbnailTile`s.
 * @param {boolean}                   [props.selecting] Something is selected: every selectable tile shows its checkbox.
 * @param {string}                    [props.className]
 */
export function ThumbnailGrid({
	label,
	children,
	selecting = false,
	className = '',
}) {
	return (
		<ul
			className={[
				'modula-admin-thumbnail-grid',
				selecting ? 'is-selecting' : '',
				className,
			]
				.filter(Boolean)
				.join(' ')}
			aria-label={label}
		>
			{Children.map(children, (tile) => (
				<li>{tile}</li>
			))}
		</ul>
	);
}
