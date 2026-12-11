export type HarmlessDialog = {
	readonly title: string
	readonly text: RegExp
	// Where it was seen and why closing it loses nothing.
	readonly seen: string
}

// The two dialogs Studio shows when it cannot read a file it was asked to open, seen together on Linux on 2026-12-11 for a 3MF whose model_settings.config was not valid XML. They report a load that already failed, and the project in the window stays as it was.
export const loadFailureDialogs: ReadonlyArray<HarmlessDialog> = [
	{
		title: "Bambu Studio error",
		text: /loading of a model file failed/iu,
		seen: "Studio on Linux, opening a print file it could not parse: 'Loading of a model file failed.', OK",
	},
	{
		title: "Warning",
		text: /does not contain any geometry data/iu,
		seen: "Studio on Linux, right after 'Loading of a model file failed.': 'The file does not contain any geometry data.', Yes",
	},
]

// Answers whether a dialog says Studio could not load the file it was opening.
export const isLoadFailure = (title: string, text: string) =>
	loadFailureDialogs.some((entry) => entry.title === title && entry.text.test(text))

// Dialogs the driver closes before a command, because they only report what already happened. Every other dialog stays open and refuses the command.
export const harmlessDialogs: ReadonlyArray<HarmlessDialog> = [
	{
		title: "Error",
		text: /the task was canceled/iu,
		// 2026-12-06 23:59 JST, after a stop. It names the print task that was canceled, shows no button, and Escape closed it by hand. Nothing waits on an answer.
		seen: "Studio on Linux, after the print was stopped: 'The task was canceled. [0300-400C ...]'",
	},
	...loadFailureDialogs,
]

export const isHarmless = (title: string, text: string) =>
	harmlessDialogs.some((entry) => entry.title === title && entry.text.test(text))

// A dialog with another title is never harmless, so the guard need not read it.
export const mayBeHarmless = (title: string) =>
	harmlessDialogs.some((entry) => entry.title === title)
