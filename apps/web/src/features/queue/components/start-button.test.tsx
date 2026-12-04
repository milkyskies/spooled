// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { StartButton, type useRunStart } from "./run-start"

afterEach(cleanup)

const startOf = (blockedBy: string | undefined): ReturnType<typeof useRunStart> => ({
	latest: undefined,
	words: undefined,
	failed: false,
	busy: false,
	retrySafe: false,
	startable: true,
	blockedBy,
})

describe("StartButton", () => {
	it("is disabled while the printer is busy and says why beside it", () => {
		render(
			<StartButton
				start={startOf("Printer busy until 18:57")}
				expanded={false}
				onClick={vi.fn()}
			/>,
		)

		expect(screen.getByRole("button", { name: "Start" }).hasAttribute("disabled")).toBe(true)
		expect(screen.getByText("Printer busy until 18:57")).toBeTruthy()
	})

	it("can be pressed when the printer is free", () => {
		render(<StartButton start={startOf(undefined)} expanded={false} onClick={vi.fn()} />)

		expect(screen.getByRole("button", { name: "Start" }).hasAttribute("disabled")).toBe(false)
	})
})
