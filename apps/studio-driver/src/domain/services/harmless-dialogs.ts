export type HarmlessDialog = {
	readonly title: string
	readonly text: RegExp
	// Where it was seen and why closing it loses nothing.
	readonly seen: string
}

// Dialogs the driver closes before a command, because they only report what already happened. Every other dialog stays open and refuses the command.
export const harmlessDialogs: ReadonlyArray<HarmlessDialog> = [
	{
		title: "Error",
		text: /the task was canceled/iu,
		// 2026-12-06 23:59 JST, after a stop. It names the print task that was canceled, shows no button, and Escape closed it by hand. Nothing waits on an answer.
		seen: "Studio on Linux, after the print was stopped: 'The task was canceled. [0300-400C ...]'",
	},
]

export const isHarmless = (title: string, text: string) =>
	harmlessDialogs.some((entry) => entry.title === title && entry.text.test(text))

// A dialog with another title is never harmless, so the guard need not read it.
export const mayBeHarmless = (title: string) =>
	harmlessDialogs.some((entry) => entry.title === title)
