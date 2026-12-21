/**
 * @typedef {'outline' | 'subtle' | 'solid' | 'strong'} TagTone
 */

const TONES = ['outline', 'subtle', 'solid', 'strong'];

/**
 * The kind of a thing, before its title: "Folder", "Library", "Gallery"
 * (the Media Library header, artboard 22). Tracked caps in a squared box;
 * the tone tells kinds apart. Decorative text, read with the title.
 *
 * @param {Object}                    props
 * @param {TagTone}                   [props.tone]      `outline` (default), `subtle` (grey fill), `solid` (ink fill), `strong` (ink outline).
 * @param {string}                    [props.className]
 * @param {import('react').ReactNode} props.children    The kind.
 */
export function Tag({ tone = 'outline', className = '', children }) {
	const shownTone = TONES.includes(tone) ? tone : 'outline';

	return (
		<span
			className={['modula-admin-tag', `is-${shownTone}`, className]
				.filter(Boolean)
				.join(' ')}
		>
			{children}
		</span>
	);
}
