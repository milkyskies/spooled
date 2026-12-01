import { bedKeys } from "@/services/api/bed/bed-keys"
import { nozzleKeys } from "@/services/api/nozzle/nozzle-keys"
import { plateKeys } from "@/services/api/plate/plate-keys"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { fittedKeys } from "./fitted-keys"

// A nozzle or build plate shows in what is fitted and in the lists, and whether a plate is ready depends on it.
export const keysChangedByParts = () => [
	fittedKeys.all,
	queueKeys.list(),
	plateKeys.all,
	nozzleKeys.all,
	bedKeys.all,
]
