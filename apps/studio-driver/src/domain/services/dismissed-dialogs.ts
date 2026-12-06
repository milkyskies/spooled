import { Context } from "effect"

// The harmless dialogs one command closed, as `title: text`. The command runner provides it, and puts the list in the detail of a failure.
export class DismissedDialogs extends Context.Service<
	DismissedDialogs,
	{ readonly closed: Array<string> }
>()("DismissedDialogs") {}
