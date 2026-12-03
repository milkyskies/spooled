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
	}
>()("DriverTiming") {}

export const defaultTiming = {
	settle: Duration.millis(1500),
	dialogWait: Duration.seconds(3),
	pollEvery: Duration.millis(250),
	commandTimeout: Duration.seconds(30),
}
