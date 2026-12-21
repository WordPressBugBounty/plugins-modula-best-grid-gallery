/**
 * The Content page's lasting Undo (content-folders ticket 18). A move's toast
 * closes after a few seconds and the next toast replaces it, while the
 * server keeps the move's Undo token for an hour. So the page keeps the
 * last move of each kind, with its Undo, until the token runs out, a newer
 * move of that kind replaces it, or it is used. The server still refuses an
 * Undo that a later change made unsafe. Pure: the page holds the state.
 */

/**
 * Kinds of move, in the order their lines show: galleries filed in folders,
 * a gallery's items moved to another gallery, then items removed from a
 * gallery (ticket 20).
 */
export const LAST_MOVE_KINDS = Object.freeze(['galleries', 'items', 'removal']);

/**
 * How long a last move is offered: a little less than the server's hour, so
 * the line is gone before the token is.
 */
export const LAST_MOVE_LIFETIME_MS = 55 * 60 * 1000;

/** No last move of any kind. */
export const NO_LAST_MOVES = Object.freeze({});

/**
 * @typedef {Object} LastMove
 * @property {string} message What the move did, as its toast said it.
 * @property {string} token   Its Undo token.
 * @property {string} [noun]  The items' noun (a gallery's items only).
 */

/**
 * @typedef {LastMove & { expiresAt: number }} StoredLastMove
 * @typedef {Object<string, StoredLastMove>}   LastMoves By kind.
 */

/**
 * @param {LastMoves}                                              moves
 * @param {string}                                                 kind  One of LAST_MOVE_KINDS.
 * @param {{ message: string, token: string|null, noun?: string }} move
 * @param {number}                                                 now   Milliseconds.
 * @return {LastMoves} The moves with this one as its kind's last; a move without a token clears the kind.
 */
export function rememberLastMove(moves, kind, move, now) {
	if (!move.token) {
		return forgetLastMove(moves, kind);
	}
	return {
		...moves,
		[kind]: { ...move, expiresAt: now + LAST_MOVE_LIFETIME_MS },
	};
}

/**
 * @param {LastMoves} moves
 * @param {string}    kind
 * @return {LastMoves} The moves without that kind's.
 */
export function forgetLastMove(moves, kind) {
	if (!moves[kind]) {
		return moves;
	}
	const { [kind]: forgotten, ...rest } = moves;
	return rest;
}

/**
 * @param {LastMoves} moves
 * @param {number}    now   Milliseconds.
 * @return {Array<LastMove & { kind: string }>} The moves still offered, in LAST_MOVE_KINDS order.
 */
export function shownLastMoves(moves, now) {
	return LAST_MOVE_KINDS.filter(
		(kind) => moves[kind] && moves[kind].expiresAt > now
	).map((kind) => {
		const { expiresAt, ...move } = moves[kind];
		return { kind, ...move };
	});
}

/**
 * @param {LastMoves} moves
 * @param {number}    now   Milliseconds.
 * @return {number|null} Milliseconds until the next offered move runs out, or null when none is offered.
 */
export function msUntilNextLastMoveExpiry(moves, now) {
	const pending = Object.values(moves)
		.map((move) => move.expiresAt - now)
		.filter((ms) => ms > 0);
	return pending.length > 0 ? Math.min(...pending) : null;
}
