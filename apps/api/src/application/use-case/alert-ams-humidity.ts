import { Effect } from "effect"
import { AlertSubject } from "../../domain/models/alert"
import { alertKeys } from "../../domain/services/alert-keys"
import type { WetUnit } from "../../domain/services/humidity-watch"
import { raiseAlert } from "./raise-alert"

// One alert for each stretch above the limit, keyed by the unit and the moment the stretch began, so a unit that stays wet is announced once. The alert is off until the owner switches the event on.
export const alertAmsHumidity = (wet: ReadonlyArray<WetUnit>, limit: number) =>
	Effect.forEach(
		wet,
		({ unit, percent, since, minutes }) =>
			raiseAlert({
				event: "amsHumidity",
				key: alertKeys.humidity(unit, since),
				subject: AlertSubject.cases.AmsHumidityHigh.make({ unit, percent, limit, minutes }),
			}),
		{ discard: true },
	).pipe(Effect.withSpan("alertAmsHumidity"))
