/**
 * A host's `sidebarPanel` entry, drawn where the free organizer has a place
 * for its id. A panel that throws while rendering is dropped with one warning
 * and the rest of the sidebar keeps working (ADR 0062: a failing registration
 * never breaks the free organizer).
 */
import { Component } from '@wordpress/element';

export default class RegisteredPanel extends Component {
	constructor(props) {
		super(props);
		this.state = { failed: false };
	}

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch(error) {
		// eslint-disable-next-line no-console -- the one diagnostic a failing entry gets (ADR 0062).
		console.warn(
			`wpchillFolders: the "${this.props.entry.id}" panel failed and is not shown.`,
			error
		);
	}

	render() {
		const { entry, panelProps } = this.props;
		if (this.state.failed || !entry.Panel) {
			return null;
		}
		const { Panel } = entry;
		return <Panel {...panelProps} />;
	}
}
