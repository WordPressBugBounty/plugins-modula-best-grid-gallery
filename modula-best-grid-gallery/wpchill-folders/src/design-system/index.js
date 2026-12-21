/**
 * The library's one door to Modula's design system, admin-ui (ADR 0060).
 * Library files import admin-ui controls from here, never from `admin-ui`
 * directly, so moving admin-ui to an external package changes this folder
 * only. `tests/test-isolation.php` enforces it. Add a control here when the
 * library first needs it; a control admin-ui lacks is added to admin-ui first.
 *
 * Styles: the library's entry stylesheets `@use` `_styles.scss` beside this file.
 */
export {
	AdminPage,
	AdminUiRoot,
	Button,
	Checkbox,
	ConfirmDialog,
	CoverCard,
	CoverCardGrid,
	Dialog,
	IconNote,
	Menu,
	MenuGroup,
	MenuItem,
	MenuSelect,
	MenuSwatch,
	MenuSwatchRow,
	Notice,
	PageHeader,
	POPOVER_FRAME_ATTRIBUTE,
	SearchField,
	SectionHeading,
	Segmented,
	Select,
	SelectionBar,
	SettingsCard,
	SettingsRow,
	SkeletonCard,
	Spinner,
	Table,
	Tag,
	TextInput,
	Toast,
	Tooltip,
	Tree,
	rowHelpId,
} from 'admin-ui';
