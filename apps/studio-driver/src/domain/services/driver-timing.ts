import { Context, Duration } from "effect"

export class DriverTiming extends Context.Service<
	DriverTiming,
	{
		// How long Studio gets to draw the Device page after its tab is clicked.
		readonly settle: Duration.Duration
		// How long a confirmation dialog gets to open after a press, and to close after it is answered.
		readonly dialogWait: Duration.Duration
		readonly pollEvery: Duration.Duration
		readonly commandTimeout: Duration.Duration
		// How long Studio gets to load a sliced file, and to open and fill the Send print job dialog.
		readonly loadWait: Duration.Duration
		// How long Studio gets to send a print job and close its dialog after Send is pressed.
		readonly sendWait: Duration.Duration
		// The limit for a whole print or preset command, which downloads a file and waits for Studio more than once.
		readonly printTimeout: Duration.Duration
	}
>()("DriverTiming") {}

export const defaultTiming = {
	settle: Duration.millis(1500),
	dialogWait: Duration.seconds(3),
	pollEvery: Duration.millis(250),
	commandTimeout: Duration.seconds(30),
	loadWait: Duration.seconds(60),
	sendWait: Duration.seconds(90),
	printTimeout: Duration.minutes(3),
}
