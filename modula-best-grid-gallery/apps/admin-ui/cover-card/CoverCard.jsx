import { Children } from '@wordpress/element';
import { Tag } from '../tag/Tag';

/**
 * A card with a cover (artboard 22, a row's cards in place of the grid):
 * the cover image, or a placeholder when there is none, the kind as a
 * `Tag` on the cover, then the title and a meta line. The whole card is
 * one link (`href`) or one button (`onClick`), named by its text; the
 * cover is decorative.
 *
 * @param {Object}                       props
 * @param {string}                       props.title
 * @param {string}                       [props.meta]      "12 images".
 * @param {string}                       [props.image]     Cover URL.
 * @param {string}                       [props.kind]      Tag text on the cover.
 * @param {import('../tag/Tag').TagTone} [props.tone]      Tag tone; `solid` by default.
 * @param {string}                       [props.href]      Makes the card a link.
 * @param {Function}                     [props.onClick]   Makes the card a button.
 * @param {string}                       [props.className]
 */
export function CoverCard({
	title,
	meta = '',
	image = '',
	kind = '',
	tone = 'solid',
	href = '',
	onClick,
	className = '',
}) {
	const classes = ['modula-admin-cover-card', className]
		.filter(Boolean)
		.join(' ');
	const content = (
		<>
			<span className="modula-admin-cover-card__cover">
				{'' !== image ? (
					<img src={image} alt="" loading="lazy" />
				) : (
					<span
						className="modula-admin-cover-card__placeholder"
						aria-hidden="true"
					/>
				)}
				{'' !== kind ? (
					<Tag tone={tone} className="modula-admin-cover-card__kind">
						{kind}
					</Tag>
				) : null}
			</span>
			<span className="modula-admin-cover-card__title">{title}</span>
			{'' !== meta ? (
				<span className="modula-admin-cover-card__meta">{meta}</span>
			) : null}
		</>
	);

	if ('' !== href) {
		return (
			<a className={classes} href={href}>
				{content}
			</a>
		);
	}

	return (
		<button type="button" className={classes} onClick={onClick}>
			{content}
		</button>
	);
}

/**
 * Cover cards in an auto-filling grid, as a named list.
 *
 * @param {Object}                    props
 * @param {string}                    props.label       Accessible name of the list.
 * @param {import('react').ReactNode} props.children    `CoverCard`s.
 * @param {string}                    [props.className]
 */
export function CoverCardGrid({ label, children, className = '' }) {
	return (
		<ul
			className={['modula-admin-cover-grid', className]
				.filter(Boolean)
				.join(' ')}
			aria-label={label}
		>
			{Children.map(children, (card) => (
				<li>{card}</li>
			))}
		</ul>
	);
}
