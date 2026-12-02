import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { afterFailure } from "./action-outcome"

const now = new Date("2026-12-01T10:00:00Z")

describe("afterFailure", () => {
	it("waits for the next attempt after the first failure", () => {
		expect(afterFailure({ kind: "move_queue_entry", attempts: 1 }, now, "db down")).toStrictEqual({
			state: "trying_again",
			nextAttemptAt: Option.some(new Date("2026-12-01T10:00:10Z")),
			lastError: Option.some("db down"),
		})
	})

	it("gives up when the waits run out", () => {
		expect(afterFailure({ kind: "move_queue_entry", attempts: 10 }, now, "db down")).toStrictEqual({
			state: "gave_up",
			nextAttemptAt: Option.none(),
			lastError: Option.some("db down"),
		})
	})
})
