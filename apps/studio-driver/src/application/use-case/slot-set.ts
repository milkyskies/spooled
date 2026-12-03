import { Effect } from "effect"
import type { SlotSet } from "../../domain/models/command"
import { controlMissing } from "../../domain/models/failure"

export const setSlot = (command: SlotSet) =>
	Effect.fail(controlMissing(`Setting ${command.slot} is not built yet`))
