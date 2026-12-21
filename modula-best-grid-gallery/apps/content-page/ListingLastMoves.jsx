import { __, sprintf } from '@wordpress/i18n';
import { Button } from 'admin-ui';

/**
 * The last move of each kind, with its Undo, above the list (content-folders
 * ticket 18): the toast's Undo closes after a few seconds or gives way to
 * the next toast, this line stays until the move can no longer be undone.
 *
 * @param {{
 *   moves: Array<import('./listingLastMove').LastMove & { kind: string }>,
 *   onUndo: (kind: string) => void,
 *   busy: boolean,
 * }} props
 * @return {import('@wordpress/element').JSX.Element|null} The lines, or nothing.
 */
export function ListingLastMoves({ moves, onUndo, busy }) {
	if (0 === moves.length) {
		return null;
	}
	return (
		<ul className="modula-content-page__last-moves">
			{moves.map((move) => (
				<li key={move.kind} className="modula-content-page__last-move">
					<span>{move.message}</span>
					<Button
						variant="link"
						disabled={busy}
						aria-label={sprintf(
							/* translators: %s: what the move did ("2 galleries moved to “Trips”."). */
							__('Undo: %s', 'modula-best-grid-gallery'),
							move.message
						)}
						onClick={() => onUndo(move.kind)}
					>
						{__('Undo', 'modula-best-grid-gallery')}
					</Button>
				</li>
			))}
		</ul>
	);
}
