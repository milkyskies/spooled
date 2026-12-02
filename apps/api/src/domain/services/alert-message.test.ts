import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { AlertSubject } from "../models/alert"
import { alertMessage } from "./alert-message"

const problem = (text: Option.Option<string>) =>
	alertMessage(
		AlertSubject.cases.PrinterProblem.make({
			plate: Option.some("cable-clips"),
			code: 0x05008099,
			text,
		}),
	)

describe("alertMessage for a printer problem", () => {
	it("puts Bambu's sentence before the code", () => {
		expect(problem(Option.some("AI detected potential print shift or collapse.")).body).toBe(
			"cable-clips · AI detected potential print shift or collapse. (0500-8099)",
		)
	})

	it("shows the code alone when the table has no sentence", () => {
		expect(problem(Option.none()).body).toBe("cable-clips · printer code 0500-8099")
	})
})
