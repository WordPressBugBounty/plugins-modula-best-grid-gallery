// Stroke icons from the Settings artboard. All are decorative: callers hide
// them from assistive technology and name the control with text.

function StrokeIcon({ size = 16, strokeWidth = 1.8, d }) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={strokeWidth}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			<path d={d} />
		</svg>
	);
}

export const CopyIcon = () => (
	<StrokeIcon
		size={14}
		strokeWidth={1.7}
		d="M9 9h12v12H9zM5 15V5a2 2 0 012-2h10"
	/>
);

export const CheckIcon = ({ size = 14 }) => (
	<StrokeIcon size={size} strokeWidth={2} d="M5 12l5 5 9-10" />
);

export const ChevronDownIcon = () => (
	<StrokeIcon size={12} strokeWidth={1.7} d="M6 9l6 6 6-6" />
);

export const ChevronLeftIcon = () => (
	<StrokeIcon strokeWidth={1.7} d="M15 18l-6-6 6-6" />
);

export const ChevronRightIcon = () => (
	<StrokeIcon strokeWidth={1.7} d="M9 18l6-6-6-6" />
);

export const PlusIcon = () => (
	<StrokeIcon size={13} strokeWidth={2.5} d="M12 5v14M5 12h14" />
);

export const SearchIcon = () => (
	<StrokeIcon d="M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4" />
);

export const SubgroupIcon = () => (
	<StrokeIcon d="M5 3v8a4 4 0 004 4h11M16 11l4 4-4 4" />
);

export const InfoIcon = () => (
	<StrokeIcon
		size={15}
		strokeWidth={1.7}
		d="M12 8v5M12 16v.01M12 3a9 9 0 100 18 9 9 0 000-18z"
	/>
);

export const WarningIcon = () => (
	<StrokeIcon size={18} d="M12 3l9.5 17h-19zM12 10v4M12 17v.01" />
);

export const ImageIcon = () => (
	<StrokeIcon
		size={20}
		strokeWidth={1.6}
		d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9.5v.01"
	/>
);

// The play mark of a video tile.
export const PlayIcon = ({ size = 22 }) => (
	<StrokeIcon size={size} d="M8 5v14l11-7z" />
);

// The mark of a content block tile: a block with lines of text.
export const ContentBlockIcon = ({ size = 14 }) => (
	<StrokeIcon size={size} d="M4 4h16v16H4zM8 9h8M8 13h8M8 17h5" />
);

// The mark of a shortcode tile: square brackets.
export const ShortcodeIcon = ({ size = 14 }) => (
	<StrokeIcon size={size} d="M9 4H5v16h4M15 4h4v16h-4" />
);

// Before "Edit gallery".
export const PencilIcon = () => (
	<StrokeIcon
		size={15}
		strokeWidth={1.7}
		d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"
	/>
);

export const CloseIcon = ({ size = 12 }) => (
	<StrokeIcon size={size} strokeWidth={2} d="M6 6l12 12M18 6L6 18" />
);

// Follows the label of a link that opens in a new tab.
export const ExternalIcon = () => (
	<StrokeIcon
		size={13}
		strokeWidth={2}
		d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"
	/>
);

// Small sizes (the plan pill) need a heavier stroke to stay legible.
export const LockIcon = ({ size = 15, strokeWidth = 1.7 }) => (
	<StrokeIcon
		size={size}
		strokeWidth={strokeWidth}
		d="M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 017 0V11"
	/>
);

// Device icons for per-device values (Segmented icon options).
export const DesktopIcon = () => (
	<StrokeIcon size={14} strokeWidth={2} d="M3 4h18v12H3zM8 20h8M12 16v4" />
);

export const TabletIcon = () => (
	<StrokeIcon size={14} strokeWidth={2} d="M5 3h14v18H5zM11 18h2" />
);

export const PhoneIcon = () => (
	<StrokeIcon size={14} strokeWidth={2} d="M7 2h10v20H7zM11 18h2" />
);
