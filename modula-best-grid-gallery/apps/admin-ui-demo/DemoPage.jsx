// admin-ui demo page (SCRIPT_DEBUG only). Its copy is sample text for the
// maintainer's review, not product copy, so it is not translated.
import { useState } from '@wordpress/element';
import {
	AdminUiRoot,
	Button,
	Checkbox,
	CopyField,
	IconNote,
	InfoIcon,
	LockedCard,
	Nav,
	NavSkeleton,
	Segmented,
	Select,
	SettingsCard,
	SettingsGroup,
	SettingsRow,
	SkeletonCard,
	TextInput,
	Textarea,
	Toggle,
	rowDescriptionId,
	rowHelpId,
	rowLabelId,
} from 'admin-ui';
import { useSettingsEditorAppearance } from 'editor-shell/appearance/SettingsEditorAppearanceContext';
import { AI_CLAIM_URL } from '../general-settings/ai-settings/aiSettings';
import { AppearanceSwitch } from './AppearanceSwitch';
import {
	ExpandableStates,
	HeaderStates,
	MatrixStates,
	NavStates,
	NotificationStates,
	PageExample,
	SingleColumnPageExample,
	TabsStates,
	ToastStates,
	ConfirmDialogStates,
} from './ChromeDemos';
import { DemoSection, DemoState, DemoStates } from './demoSections';
import {
	DisclosureStates,
	NoticeStates,
	SpinnerStates,
	StepsStates,
	TooltipStates,
} from './AssistantDemos';
import {
	ImagePickerStates,
	RangeStates,
	TokenPickerStates,
} from './PickerDemos';
import {
	CoverCardStates,
	MenuSelectStates,
	OrganizerSidebarDemo,
	SectionHeadingStates,
	SelectionBarStates,
	TagStates,
	TreeStates,
} from './OrganizerDemos';
import {
	AccordionStates,
	ChipStates,
	ChoiceListStates,
	ColorFieldStates,
	DeviceSwitchStates,
	DialogStates,
	MenuStates,
	PlanBadgeStates,
	PositionPadStates,
	PresetTilesStates,
	ResetButtonStates,
	UndoToastStates,
	UnitInputStates,
	UnitRangeStates,
} from './EditorDemos';

/**
 * The gallery editor's primitives, grouped after the Settings controls.
 * Each is new for the editor redesign and awaits approval here.
 */
function EditorSections() {
	return (
		<>
			<header className="modula-admin-demo__group">
				<h2 className="modula-admin-demo__title">Editor primitives</h2>
				<p className="modula-admin-demo__intro">
					New for the gallery editor redesign (“1 · Editor” artboard),
					for approval before the editor uses them.
				</p>
			</header>
			<DemoSection
				title="Range with unit box"
				description="The value and a unit menu in a box after the slider. Changing the unit only reports it; the editor converts the value."
			>
				<UnitRangeStates />
			</DemoSection>
			<DemoSection
				title="Number with unit"
				description="Typed number and its fixed unit in one field (Gallery width)."
			>
				<UnitInputStates />
			</DemoSection>
			<DemoSection
				title="Device switch"
				description="Segmented with icon-only options, for per-device values. Each icon is named and has a tooltip."
			>
				<DeviceSwitchStates />
			</DemoSection>
			<DemoSection
				title="Color"
				description="Swatch button; it opens presets, a hex field, Custom (the browser’s picker) and opacity under it. Escape in the panel closes it."
			>
				<ColorFieldStates />
			</DemoSection>
			<DemoSection
				title="Preset tiles"
				description="One-of-several tiles, as pressed buttons. A locked tile stays clickable and shows its PRO pill; the editor opens the upsell."
			>
				<PresetTilesStates />
			</DemoSection>
			<DemoSection
				title="Choice list"
				description="One-of-several full-width rows, as pressed buttons; the chosen row shows the ink check."
			>
				<ChoiceListStates />
			</DemoSection>
			<DemoSection
				title="Plan and PRO pills"
				description="PlanBadge gains the editor’s PRO tones and a lock; with onClick it is a button."
			>
				<PlanBadgeStates />
			</DemoSection>
			<DemoSection
				title="Reset dot"
				description="Marks a changed value or section; hover or keyboard focus turns it into a cross."
			>
				<ResetButtonStates />
			</DemoSection>
			<DemoSection
				title="Menu and popover"
				description="Anchored under the trigger. Arrow keys, Home and End move through a menu; Escape closes and returns focus to the trigger; a click outside or Tab closes."
			>
				<MenuStates />
			</DemoSection>
			<DemoSection
				title="Chip"
				description="A pill with an optional remove button (filters)."
			>
				<ChipStates />
			</DemoSection>
			<DemoSection
				title="Accordion sections"
				description="“More settings”: each heading button expands its section in place. The reset dot and the PRO pill sit in the header."
			>
				<AccordionStates />
			</DemoSection>
			<DemoSection
				title="Position pad"
				description="Watermark position: nine places on the image, as a radio group. The canvas drags freely, but the stored value is one of nine places, so the pad snaps to them."
			>
				<PositionPadStates />
			</DemoSection>
			<DemoSection
				title="Toast with Undo"
				description="Stays 8 s, and waits while hovered or focused. Undo dismisses it."
			>
				<UndoToastStates />
			</DemoSection>
			<DemoSection
				title="Dialog"
				description="A large modal panel (Add media): title, a tab list in the header, Close. The page behind is inert, so Tab stays inside; Escape and Close close it and focus returns to the button that opened it. A tab can carry a PRO pill."
			>
				<DialogStates />
			</DemoSection>
		</>
	);
}

/**
 * The organizer sidebar's primitives (Media Library, artboard 22), for
 * approval before media folders use them.
 */
function OrganizerSections() {
	return (
		<>
			<header className="modula-admin-demo__group">
				<h2 className="modula-admin-demo__title">
					Organizer sidebar primitives
				</h2>
				<p className="modula-admin-demo__intro">
					New for media folders on admin-ui (“22 · Media Library”
					artboard), for approval before the sidebar uses them.
				</p>
			</header>
			<DemoSection
				title="Sidebar (tree and section headings together)"
				description="Choose rows with a click or the keyboard: one tab stop, Up and Down move, Right opens or enters, Left closes or goes to the parent, Home and End, Enter or Space chooses, Shift+F10 opens a folder’s menu (New subfolder, Rename, Delete). Drag the sample file onto a folder, Unfiled or a gallery to see the drop state; drag a folder to reorder (top or bottom edge) or nest (middle)."
			>
				<OrganizerSidebarDemo />
			</DemoSection>
			<DemoSection
				title="Tree"
				description="Rows with level, icon, label, an optional mark after it and a count."
			>
				<TreeStates />
			</DemoSection>
			<DemoSection
				title="Section heading"
				description="A label, a count, the supplier’s tag, a PRO pill when locked, and the chevron. The whole heading is one button."
			>
				<SectionHeadingStates />
			</DemoSection>
			<DemoSection
				title="Selection bar"
				description="Over the grid while files are selected: the count (announced), Select all, the page’s actions and Cancel."
			>
				<SelectionBarStates />
			</DemoSection>
			<DemoSection
				title="Tag"
				description="The kind of what is open, before its title in the Media Library header."
			>
				<TagStates />
			</DemoSection>
			<DemoSection
				title="Menu select"
				description="A select drawn as a field-sized menu button; nested options step in by their depth (the media folder field in attachment details)."
			>
				<MenuSelectStates />
			</DemoSection>
			<DemoSection
				title="Cover card"
				description="Cards in place of a grid (an album’s galleries): cover or placeholder, the kind on the cover, title and meta. A card is one link or one button."
			>
				<CoverCardStates />
			</DemoSection>
		</>
	);
}

const LICENSES = [
	{ value: 'none', label: 'None' },
	{ value: 'by', label: 'CC BY 4.0' },
	{ value: 'by-sa', label: 'CC BY-SA 4.0' },
	{ value: 'cc0', label: 'CC0 (public domain)' },
];

const COMPRESSION = [
	{ value: 'lossless', label: 'Lossless' },
	{ value: 'lossy', label: 'Lossy' },
	{ value: 'glossy', label: 'Glossy' },
];

const COLOR_TOKENS = [
	'ink',
	'ink-hover',
	'ink-muted',
	'ink-soft',
	'surface',
	'surface-sunken',
	'surface-segment',
	'surface-hover',
	'border',
	'border-divider',
	'border-strong',
	'border-field',
	'success',
	'danger',
	'plan-ink',
	'plan-surface',
];

const UPGRADE_URL = 'https://wp-modula.com/pricing/';

function TokenSwatches() {
	return (
		<div className="modula-admin-demo__swatches">
			{COLOR_TOKENS.map((token) => (
				<div key={token} className="modula-admin-demo__swatch">
					<span
						className="modula-admin-demo__swatch-chip"
						style={{ background: `var(--modula-admin-${token})` }}
					/>
					<code>--modula-admin-{token}</code>
				</div>
			))}
		</div>
	);
}

function TypeScale() {
	return (
		<div className="modula-admin-demo__type">
			<p className="modula-admin-demo__type-title">
				Section title · 20 / 400 — General / Galleries
			</p>
			<p className="modula-admin-demo__type-card">
				Card title · 15 / 600 — Image licensing
			</p>
			<p className="modula-admin-demo__type-body">
				Body · 15 / 400 — Galleries get their own page
			</p>
			<p className="modula-admin-demo__type-help">
				Help · 13.5 / 400 — Shows the chosen license in the lightbox.
			</p>
			<code>Mono · 13 — yoursite.com/modula-gallery/wedding-day/</code>
		</div>
	);
}

function ToggleStates() {
	const [checked, setChecked] = useState(true);

	return (
		<DemoStates>
			<DemoState label="Interactive">
				<Toggle
					checked={checked}
					onChange={setChecked}
					aria-label="Interactive toggle"
				/>
			</DemoState>
			<DemoState label="Off">
				<Toggle checked={false} aria-label="Off toggle" />
			</DemoState>
			<DemoState label="On">
				<Toggle checked aria-label="On toggle" />
			</DemoState>
			<DemoState label="Disabled off">
				<Toggle
					checked={false}
					disabled
					aria-label="Disabled off toggle"
				/>
			</DemoState>
			<DemoState label="Disabled on">
				<Toggle checked disabled aria-label="Disabled on toggle" />
			</DemoState>
			<DemoState label="Focus" forceFocus>
				<Toggle checked aria-label="Focused toggle" />
			</DemoState>
		</DemoStates>
	);
}

function CheckboxStates() {
	const [checked, setChecked] = useState(false);
	const [chip, setChip] = useState(true);

	return (
		<DemoStates>
			<DemoState label="Interactive">
				<Checkbox
					checked={checked}
					onChange={setChecked}
					label="Alt text"
				/>
			</DemoState>
			<DemoState label="Off">
				<Checkbox checked={false} aria-label="Off checkbox" />
			</DemoState>
			<DemoState label="On">
				<Checkbox checked aria-label="On checkbox" />
			</DemoState>
			<DemoState label="Disabled on">
				<Checkbox checked disabled label="Upload" />
			</DemoState>
			<DemoState label="Disabled off">
				<Checkbox checked={false} disabled label="Publish" />
			</DemoState>
			<DemoState label="Focus" forceFocus>
				<Checkbox checked aria-label="Focused checkbox" />
			</DemoState>
			<DemoState label="Bordered (interactive)">
				<Checkbox
					checked={chip}
					onChange={setChip}
					bordered
					label="Title"
				/>
			</DemoState>
			<DemoState label="Bordered off">
				<Checkbox checked={false} bordered label="Caption" />
			</DemoState>
		</DemoStates>
	);
}

function SegmentedStates() {
	const [value, setValue] = useState('lossy');

	return (
		<DemoStates>
			<DemoState label="Interactive">
				<Segmented
					options={COMPRESSION}
					value={value}
					onChange={setValue}
					aria-label="Thumbnails"
				/>
			</DemoState>
			<DemoState label="Disabled">
				<Segmented
					options={COMPRESSION}
					value="lossless"
					disabled
					aria-label="Disabled compression"
				/>
			</DemoState>
			<DemoState label="One option disabled">
				<Segmented
					options={COMPRESSION.map((option) => ({
						...option,
						disabled: 'glossy' === option.value,
					}))}
					value="lossy"
					aria-label="Compression with Glossy unavailable"
				/>
			</DemoState>
			<DemoState label="Focus" forceFocus>
				<Segmented
					options={COMPRESSION}
					value="glossy"
					aria-label="Focused compression"
				/>
			</DemoState>
		</DemoStates>
	);
}

function FieldStates() {
	const [text, setText] = useState('modula-gallery');
	const [license, setLicense] = useState('by');
	const [message, setMessage] = useState('');

	return (
		<>
			<DemoStates>
				<DemoState label="Text · interactive">
					<TextInput
						value={text}
						onChange={setText}
						aria-label="Gallery slug"
					/>
				</DemoState>
				<DemoState label="Text · placeholder">
					<TextInput
						value=""
						placeholder="gallery_id"
						aria-label="Link parameter"
					/>
				</DemoState>
				<DemoState label="Text · disabled">
					<TextInput
						value="modula-album"
						disabled
						aria-label="Disabled slug"
					/>
				</DemoState>
				<DemoState label="Text · focus" forceFocus>
					<TextInput value="wedding-day" aria-label="Focused slug" />
				</DemoState>
				<DemoState label="Text · error">
					<TextInput
						value="my gallery"
						error="Use letters, numbers and dashes only."
						aria-label="Invalid slug"
					/>
				</DemoState>
			</DemoStates>
			<DemoStates>
				<DemoState label="Select · interactive">
					<Select
						options={LICENSES}
						value={license}
						onChange={setLicense}
						aria-label="License"
					/>
				</DemoState>
				<DemoState label="Select · disabled">
					<Select
						options={LICENSES}
						value="none"
						disabled
						aria-label="Disabled license"
					/>
				</DemoState>
				<DemoState label="Select · focus" forceFocus>
					<Select
						options={LICENSES}
						value="cc0"
						aria-label="Focused license"
					/>
				</DemoState>
				<DemoState label="Select · error">
					<Select
						options={LICENSES}
						value="none"
						error="This preset no longer exists."
						aria-label="Invalid select"
					/>
				</DemoState>
			</DemoStates>
			<DemoStates>
				<DemoState label="Textarea · interactive">
					<Textarea
						value={message}
						onChange={setMessage}
						placeholder="Optional. The image link is added at the end."
						aria-label="Email message"
					/>
				</DemoState>
				<DemoState label="Textarea · disabled">
					<Textarea
						value="Hi,"
						disabled
						aria-label="Disabled message"
					/>
				</DemoState>
				<DemoState label="Textarea · focus" forceFocus>
					<Textarea value="Thank you!" aria-label="Focused message" />
				</DemoState>
				<DemoState label="Textarea · error">
					<Textarea
						value=""
						error="A message is required."
						aria-label="Invalid message"
					/>
				</DemoState>
			</DemoStates>
		</>
	);
}

function ButtonStates() {
	return (
		<DemoStates>
			<DemoState label="Primary">
				<Button variant="primary">Save changes</Button>
			</DemoState>
			<DemoState label="Secondary">
				<Button>Send a test email</Button>
			</DemoState>
			<DemoState label="Ghost">
				<Button variant="ghost">Cancel</Button>
			</DemoState>
			<DemoState label="Danger">
				<Button variant="danger">Disconnect</Button>
			</DemoState>
			<DemoState label="With icon">
				<Button icon={<InfoIcon />}>Get a key</Button>
			</DemoState>
			<DemoState label="Link">
				<Button
					href={UPGRADE_URL}
					target="_blank"
					rel="noopener noreferrer"
				>
					Open pricing
				</Button>
			</DemoState>
			<DemoState label="Text link (new)">
				<Button variant="link">Clear activity</Button>
			</DemoState>
			<DemoState label="Primary disabled">
				<Button variant="primary" disabled>
					Save changes
				</Button>
			</DemoState>
			<DemoState label="Secondary disabled">
				<Button disabled>Download</Button>
			</DemoState>
			<DemoState label="Focus" forceFocus>
				<Button variant="primary">Turn on selling</Button>
			</DemoState>
		</DemoStates>
	);
}

function CopyFieldStates() {
	return (
		<DemoStates>
			<DemoState label="Interactive (click Copy)">
				<CopyField
					value="[modula_all_galleries]"
					copyLabel="Copy shortcode"
				/>
			</DemoState>
			<DemoState label="Long value (truncates)">
				<CopyField
					value="http://localhost:10003/wp-json/mcp/mcp-adapter-default-server"
					copyLabel="Copy server link"
				/>
			</DemoState>
			<DemoState label="Multiline (new)">
				<CopyField
					value={
						'{\n  "mcpServers": {\n    "modula-localhost": { "url": "http://localhost:10003/wp-json/mcp/mcp-adapter-default-server" }\n  }\n}'
					}
					copyLabel="Copy the config"
					multiline
				/>
			</DemoState>
			<DemoState label="Disabled">
				<CopyField
					value="[modula_all_galleries]"
					copyLabel="Copy shortcode"
					disabled
				/>
			</DemoState>
			<DemoState label="Focus" forceFocus>
				<CopyField
					value="[modula_all_galleries]"
					copyLabel="Copy shortcode"
				/>
			</DemoState>
		</DemoStates>
	);
}

function CardExample() {
	const [pageGal, setPageGal] = useState(true);
	const [slug, setSlug] = useState('modula-gallery');
	const [license, setLicense] = useState('by');
	const [author, setAuthor] = useState('');
	const [showLicense, setShowLicense] = useState(false);
	const [thumbs, setThumbs] = useState('lossy');
	const slugExample = `yoursite.com/${slug.trim() || 'modula-gallery'}/wedding-day/`;

	return (
		<div className="modula-admin-demo__cards">
			<SettingsCard title="Standalone pages">
				<SettingsRow
					label="Galleries get their own page"
					controlId="demo-page-gal"
				>
					<Toggle
						id="demo-page-gal"
						checked={pageGal}
						onChange={setPageGal}
					/>
				</SettingsRow>
				{pageGal ? (
					<SettingsGroup title="Gallery address">
						<SettingsRow
							label="Gallery slug"
							controlId="demo-gal-slug"
							help={
								<>
									Address: <code>{slugExample}</code>
								</>
							}
						>
							<TextInput
								id="demo-gal-slug"
								value={slug}
								onChange={setSlug}
								aria-describedby={rowHelpId('demo-gal-slug')}
							/>
						</SettingsRow>
					</SettingsGroup>
				) : null}
				<SettingsRow
					label="Albums get their own page"
					controlId="demo-page-alb"
				>
					<Toggle id="demo-page-alb" checked={false} />
				</SettingsRow>
			</SettingsCard>

			<SettingsCard title="Page with all galleries">
				<SettingsRow
					label="Shortcode"
					controlId="demo-shortcode"
					labelElement="span"
				>
					<CopyField
						value="[modula_all_galleries]"
						copyLabel="Copy shortcode"
					/>
				</SettingsRow>
			</SettingsCard>

			<SettingsCard
				title="Image licensing"
				note="Used when visitors share an image by email. Turn Email sharing on per gallery, in Interact › Share."
			>
				<SettingsRow
					label="License"
					controlId="demo-license"
					help="Shows the chosen license, with the author and company, in the lightbox, so visitors know how they may reuse the photos."
				>
					<Select
						id="demo-license"
						options={LICENSES}
						value={license}
						onChange={setLicense}
						aria-describedby={rowHelpId('demo-license')}
					/>
				</SettingsRow>
				{'none' !== license ? (
					<SettingsGroup title="License details">
						<SettingsRow label="Author" controlId="demo-author">
							<TextInput
								id="demo-author"
								value={author}
								onChange={setAuthor}
							/>
						</SettingsRow>
						<SettingsRow
							label="Show the license under galleries"
							controlId="demo-show-license"
						>
							<Toggle
								id="demo-show-license"
								checked={showLicense}
								onChange={setShowLicense}
							/>
						</SettingsRow>
					</SettingsGroup>
				) : null}
				<SettingsRow
					label="Email message"
					controlId="demo-share-msg"
					stacked
				>
					<Textarea
						id="demo-share-msg"
						value=""
						placeholder="Optional."
					/>
				</SettingsRow>
			</SettingsCard>

			<SettingsCard title="Smart Captions">
				<SettingsRow
					label="API key"
					controlId="demo-ai-key"
					description={<a href={AI_CLAIM_URL}>Get a key</a>}
					help="Your API key is valid and you have 120 credits left"
				>
					<TextInput
						id="demo-ai-key"
						value=""
						placeholder="Paste your key"
						aria-describedby={rowHelpId('demo-ai-key')}
					/>
				</SettingsRow>
				<SettingsRow
					label="Images you already have"
					controlId="demo-ai-fill"
					description="Write text for images that have none."
				>
					<Button
						id="demo-ai-fill"
						aria-describedby={rowDescriptionId('demo-ai-fill')}
					>
						Fill in missing text
					</Button>
				</SettingsRow>
			</SettingsCard>

			<SettingsCard title="Image compression">
				<SettingsRow
					label="Thumbnails"
					controlId="demo-thumbs"
					labelElement="span"
					help={<IconNote>Not available on a local site.</IconNote>}
				>
					<Segmented
						options={COMPRESSION}
						value={thumbs}
						onChange={setThumbs}
						aria-labelledby={rowLabelId('demo-thumbs')}
						aria-describedby={rowHelpId('demo-thumbs')}
					/>
				</SettingsRow>
			</SettingsCard>
		</div>
	);
}

function LockedCardExample() {
	return (
		<div className="modula-admin-demo__cards">
			<LockedCard
				title="Standalone pages"
				plan="Trio"
				upgradeHref={UPGRADE_URL}
			>
				<SettingsRow
					label="Galleries get their own page"
					controlId="demo-locked-gal"
				>
					<Toggle id="demo-locked-gal" checked={false} />
				</SettingsRow>
				<SettingsRow
					label="Albums get their own page"
					controlId="demo-locked-alb"
				>
					<Toggle id="demo-locked-alb" checked={false} />
				</SettingsRow>
			</LockedCard>
			<LockedCard
				title="Watermark"
				plan="Business"
				upgradeHref={UPGRADE_URL}
				note="Adds your watermark to new images."
			>
				<SettingsRow label="Position" controlId="demo-locked-pos">
					<Select
						id="demo-locked-pos"
						options={[
							{ value: 'bottom_right', label: 'Bottom right' },
						]}
						value="bottom_right"
					/>
				</SettingsRow>
				<SettingsRow
					label="Keep the original images"
					controlId="demo-locked-backup"
				>
					<Toggle id="demo-locked-backup" checked />
				</SettingsRow>
			</LockedCard>
			<LockedCard
				title="Every control, locked"
				plan="Starter"
				upgradeHref={UPGRADE_URL}
			>
				<SettingsRow label="Client ID" controlId="demo-locked-text">
					<TextInput id="demo-locked-text" value="abc123" />
				</SettingsRow>
				<SettingsRow
					label="Compression"
					controlId="demo-locked-seg"
					labelElement="span"
				>
					<Segmented
						options={COMPRESSION}
						value="lossy"
						aria-labelledby={rowLabelId('demo-locked-seg')}
					/>
				</SettingsRow>
				<SettingsRow
					label="Fill in"
					controlId="demo-locked-check"
					labelElement="span"
				>
					<Checkbox checked bordered label="Alt text" />
					<Checkbox checked={false} bordered label="Caption" />
				</SettingsRow>
				<SettingsRow
					label="Redirect URI"
					controlId="demo-locked-copy"
					labelElement="span"
				>
					<CopyField
						value="localhost:10003/wp-admin/admin.php"
						copyLabel="Copy redirect URI"
					/>
				</SettingsRow>
				<SettingsRow
					label="Instructions"
					controlId="demo-locked-textarea"
					stacked
				>
					<Textarea
						id="demo-locked-textarea"
						value="Pay at pickup."
					/>
				</SettingsRow>
			</LockedCard>
		</div>
	);
}

export function DemoPage() {
	const { appearance } = useSettingsEditorAppearance();

	return (
		<AdminUiRoot appearance={appearance} className="modula-admin-demo">
			<header className="modula-admin-demo__header">
				<h1 className="modula-admin-demo__title">admin-ui demo</h1>
				<p className="modula-admin-demo__intro">
					Every admin-ui control in every state, from the Settings
					artboard. Tab through the page to check real focus; the
					“Focus” states draw it without the keyboard. The switch
					shows the page light or dark; System follows the computer,
					and the gallery editor shares the choice.
				</p>
				<AppearanceSwitch />
			</header>
			<DemoSection title="Color tokens">
				<TokenSwatches />
			</DemoSection>
			<DemoSection title="Type">
				<TypeScale />
			</DemoSection>
			<DemoSection title="Toggle">
				<ToggleStates />
			</DemoSection>
			<DemoSection title="Checkbox">
				<CheckboxStates />
			</DemoSection>
			<DemoSection title="Segmented control">
				<SegmentedStates />
			</DemoSection>
			<DemoSection title="Text input, select, textarea">
				<FieldStates />
			</DemoSection>
			<DemoSection title="Button">
				<ButtonStates />
			</DemoSection>
			<DemoSection title="Copy field">
				<CopyFieldStates />
			</DemoSection>
			<DemoSection
				title="Image picker"
				description="New, not in the design (Watermark). The thumbnail frame keeps its size, so choosing or removing an image does not move the row."
			>
				<ImagePickerStates />
			</DemoSection>
			<DemoSection
				title="Range"
				description="New, not in the design (Watermark margin). The value is read out after the slider."
			>
				<RangeStates />
			</DemoSection>
			<DemoSection
				title="Post picker"
				description="New, not in the design (Image Guardian exceptions). Results open under the field and push the rows below down; arrow keys move through them, Enter adds one, Escape closes them."
			>
				<TokenPickerStates />
			</DemoSection>
			<DemoSection
				title="Notice"
				description="A tinted message inside a card. Warning is the artboard’s amber note (AI assistants); error is new, for failed actions. With onDismiss it ends with a close button."
			>
				<NoticeStates />
			</DemoSection>
			<DemoSection
				title="Tooltip"
				description="New, not in the design (the editor’s ⓘ help). Opens on hover and focus, describes its trigger, Escape hides it."
			>
				<TooltipStates />
			</DemoSection>
			<DemoSection
				title="Spinner"
				description="New, not in the design (editor loading states). Decorative; the status region around it says what loads."
			>
				<SpinnerStates />
			</DemoSection>
			<DemoSection
				title="Steps"
				description="Numbered instructions (Connect an assistant)."
			>
				<StepsStates />
			</DemoSection>
			<DemoSection
				title="Disclosure"
				description="A text button that shows or hides what follows (Can’t sign in? Use a password, Recent activity)."
			>
				<DisclosureStates />
			</DemoSection>
			<DemoSection
				title="Settings card"
				description="Cards composed as in the Galleries and Performance sections: rows, nested groups, row help and a card note."
			>
				<CardExample />
			</DemoSection>
			<DemoSection
				title="Locked card"
				description="New, not in the design: a Pro card in Lite. The controls stay visible but disabled, with the plan badge and Upgrade."
			>
				<LockedCardExample />
			</DemoSection>
			<DemoSection
				title="Page"
				description="A working Settings page: nav, search (try “lazy”), Galleries toggle → Unsaved changes → Save changes → Saving… → All changes saved and a toast. Roles, Connections and Email show the composite controls in place."
			>
				<PageExample />
			</DemoSection>
			<DemoSection
				title="Page · 782px and below"
				description="The stacked layout: the nav sits above the content. Drawn here at 782px wide; the real page switches at a 782px viewport."
			>
				<div className="modula-admin-demo__narrow">
					<PageExample stacked />
				</div>
			</DemoSection>
			<DemoSection
				title="Single-column page"
				description="A page whose controls save at once and that has no nav (Extensions): the header shows the title and the bell, without the save state or Save, and the content is the only column."
			>
				<SingleColumnPageExample />
			</DemoSection>
			<DemoSection
				title="Single-column page · 782px and below"
				description="The same page in the stacked layout: the gutter narrows. Drawn here at 782px wide."
			>
				<div className="modula-admin-demo__narrow">
					<SingleColumnPageExample stacked />
				</div>
			</DemoSection>
			<DemoSection title="Page header">
				<HeaderStates />
			</DemoSection>
			<DemoSection
				title="Notifications"
				description="The header bell and its off-canvas panel. Focus moves to Close and stays in the panel; Escape closes it and returns focus to the bell."
			>
				<NotificationStates />
			</DemoSection>
			<DemoSection title="Nav and search">
				<NavStates />
			</DemoSection>
			<DemoSection title="Toast">
				<ToastStates />
			</DemoSection>
			<DemoSection
				title="Confirm dialog"
				description="Before a destructive action. Focus starts on Cancel and returns to the trigger."
			>
				<ConfirmDialogStates />
			</DemoSection>
			<DemoSection
				title="Tabs"
				description="Inside a section (Email, Roles). Only the selected tab is in the tab order; arrow keys, Home and End move between tabs."
			>
				<TabsStates />
			</DemoSection>
			<DemoSection title="Expandable row">
				<ExpandableStates />
			</DemoSection>
			<DemoSection title="Matrix">
				<MatrixStates />
			</DemoSection>
			<DemoSection
				title="Loading"
				description="Placeholders while a page loads its data: the nav column and settings cards. They pulse, except with reduced motion."
			>
				<DemoStates>
					<DemoState label="Nav">
						<Nav label="Loading demo">
							<NavSkeleton />
						</Nav>
					</DemoState>
					<DemoState label="Settings card">
						<SkeletonCard rows={3} />
					</DemoState>
				</DemoStates>
			</DemoSection>
			<EditorSections />
			<OrganizerSections />
		</AdminUiRoot>
	);
}
