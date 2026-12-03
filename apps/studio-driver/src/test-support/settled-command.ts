import { Effect } from "effect"
import { getCommand } from "../application/use-case/submit-command"

// Waits for a command running in the background to settle, giving up after a bounded number of polls.
export const settled = (id: string) =>
	Effect.gen(function* () {
		for (let poll = 0; poll < 500; poll++) {
			const status = yield* getCommand(id)

			if (status.state !== "running") return status

			yield* Effect.sleep("1 millis")
		}

		return yield* Effect.die(`command ${id} was still running after 500 polls`)
	})
