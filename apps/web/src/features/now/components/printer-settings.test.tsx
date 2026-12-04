// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { type PrinterState, PrinterStatus } from "@/models/printer-status"
import { PrinterSettings } from "./printer-settings"

afterEach(cleanup)

const statusOf = (state: PrinterState) =>
	new PrinterStatus({
		connected: true,
		state,
		plate: undefined,
		progressPercent: undefined,
		remainingMinutes: undefined,
		layer: undefined,
		totalLayers: undefined,
		startedAt: undefined,
		updatedAt: undefined,
		faults: [],
		stage: undefined,
		nozzle: undefined,
		bed: { current: 24, target: 0 },
		chamber: undefined,
		leftNozzle: { current: 25, target: 0 },
		rightNozzle: undefined,
		speed: "standard",
		doorOpen: undefined,
		fans: [{ id: "part", name: "Part cooling", percent: 47 }],
		queueEntryId: undefined,
		slotLines: [],
		amsUnits: [],
		feeds: [],
	})

describe("the printer card's settings", () => {
	it("asks before Sport, and moves a fan by one ten percent step", async () => {
		const send = vi.fn()
		render(<PrinterSettings status={statusOf("printing")} disabled={false} send={send} />)

		await userEvent.click(screen.getByRole("button", { name: "Sport" }))

		expect(send).not.toHaveBeenCalled()

		await userEvent.click(screen.getByRole("button", { name: "Print at Sport" }))
		await userEvent.click(screen.getByRole("button", { name: "Speed up the part cooling fan" }))

		expect(send.mock.calls).toEqual([
			[{ kind: "speed", level: "sport" }],
			[{ kind: "fan", fan: "part", percent: 60 }],
		])
	})

	it("offers the heaters only outside a print, and refuses a bed above the printer's limit", async () => {
		const send = vi.fn()
		const { rerender } = render(
			<PrinterSettings status={statusOf("printing")} disabled={false} send={send} />,
		)

		expect(screen.queryByRole("list", { name: "Heaters" })).toBeNull()

		rerender(<PrinterSettings status={statusOf("idle")} disabled={false} send={send} />)

		await userEvent.type(screen.getByLabelText(/^Bed/u), "130")

		expect(screen.getByText("The bed goes up to 120 °C on this printer.")).toBeDefined()
		expect(
			screen
				.getAllByRole("button", { name: "Heat" })
				.every((button) => button.hasAttribute("disabled")),
		).toBe(true)
	})

	it("disables every control while a command waits", () => {
		render(<PrinterSettings status={statusOf("printing")} disabled={true} send={vi.fn()} />)

		expect(screen.getAllByRole("button").every((button) => button.hasAttribute("disabled"))).toBe(
			true,
		)
	})
})
