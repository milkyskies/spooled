import { Duration, Option } from "effect"

// The wait after each failed attempt to record an ended print. The failure after the last wait ends the retries.
const waits = [
	Duration.seconds(10),
	Duration.seconds(30),
	Duration.minutes(1),
	Duration.minutes(2),
	Duration.minutes(5),
	Duration.minutes(5),
	Duration.minutes(10),
	Duration.minutes(15),
	Duration.minutes(20),
]

export const waitAfterAttempt = (attempts: number): Option.Option<Duration.Duration> =>
	Option.fromUndefinedOr(waits[attempts - 1])
