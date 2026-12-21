/**
 * A menu's locked choices (paid-code-to-pro 41): with a locked-choice
 * callback, an option a plan locks is listed choosable, and choosing it calls
 * the callback (the editor's upsell) instead of `onChange`, so the stored
 * value does not change. Without a callback the menu is left as it is.
 *
 * @package
 */

/**
 * @template {{ value: string, disabled?: boolean }} Option
 * @param {Object}                                     args
 * @param {Option[]}                                   args.options        The menu's options.
 * @param {(option: Option) => boolean}                args.isLocked       Whether an option is locked.
 * @param {(value: string) => void}                    args.onChange       Stores a choice.
 * @param {((option: Option) => void)|null|undefined} args.onLockedChoice Opens the upsell of a locked option.
 * @return {{ options: Option[], onChange: (value: string) => void }} The menu to draw.
 */
export function withLockedChoices({
	options,
	isLocked,
	onChange,
	onLockedChoice,
}) {
	if (typeof onLockedChoice !== 'function') {
		return { options, onChange };
	}
	const locked = new Map(
		options
			.filter((option) => isLocked(option))
			.map((option) => [option.value, option])
	);
	return {
		options: options.map((option) =>
			locked.has(option.value) ? { ...option, disabled: false } : option
		),
		onChange: (value) => {
			const option = locked.get(value);
			if (option) {
				onLockedChoice(option);
				return;
			}
			onChange(value);
		},
	};
}
