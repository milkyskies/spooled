import { Context, Duration } from "effect"

export class DriverTiming extends Context.Service<
	DriverTiming,
	{
		// How long Studio gets to draw the Device page after its tab is clicked.
		readonly settle: Duration.Duration
		// How long Studio gets to show the print stopped, after the driver answered the Cancel print confirmation with Yes.
		readonly stopWait: Duration.Duration
		// How long a confirmation dialog gets to open after a press, and to close after it is answered.
		readonly dialogWait: Duration.Duration
		readonly pollEvery: Duration.Duration
		readonly commandTimeout: Duration.Duration
		// How long Studio gets to load a sliced file, and to open and fill the Send print job dialog.
		readonly loadWait: Duration.Duration
		// How long the Send print job dialog may stay black on Linux after the driver first raises it.
		readonly paintWait: Duration.Duration
		// How long Studio gets to send a print job and close its dialog after Send is pressed.
		readonly sendWait: Duration.Duration
		// How long Studio gets to slice a plate it opened unsliced, from the Slice plate click until Print plate is green.
		readonly sliceWait: Duration.Duration
		// How long the plate may show ready to slice, with no progress, before the driver takes the slice as failed.
		readonly sliceIdle: Duration.Duration
		// The limit for a whole print or preset command, which downloads a file and waits for Studio more than once.
		readonly printTimeout: Duration.Duration
		// How long the self-check waits for a running command to let go of Studio before it answers Busy.
		readonly lockWait: Duration.Duration
		readonly healthTimeout: Duration.Duration
	}
>()("DriverTiming") {}

export const defaultTiming = {
	settle: Duration.millis(1500),
	stopWait: Duration.seconds(15),
	dialogWait: Duration.seconds(3),
	pollEvery: Duration.millis(250),
	commandTimeout: Duration.seconds(30),
	loadWait: Duration.seconds(60),
	paintWait: Duration.seconds(20),
	sendWait: Duration.seconds(90),
	sliceWait: Duration.minutes(4),
	sliceIdle: Duration.seconds(5),
	// A print-prepare that slices: download, a 60 s load, the toast wait, a 4 min slice and a 60 s Send dialog.
	printTimeout: Duration.minutes(8),
	lockWait: Duration.seconds(3),
	healthTimeout: Duration.seconds(30),
}
