/**
 * The library's one public client module for hosts (ADR 0061): the organizer
 * sidebar of a folder scope, mounted beside the host's own list. A host
 * imports this file and nothing deeper. Its styles come with it; the host
 * page draws admin-ui (ADR 0060) and its tokens around it.
 *
 * See the README, "The organizer sidebar", for the props and the handle.
 */
import './organizer.scss';

export { default as FolderOrganizer } from './FolderOrganizer';
// The view of a host section's row (`onViewChange` reports it), built and read by its owner.
export { hostRowView, parseHostView } from './hostSlots';
// Undo of a move, without the sidebar (the host's toast or "Undo last move").
export { undoObjectsMove } from './folderScopeRequests';
