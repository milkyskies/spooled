// @vitest-environment happy-dom
import { cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type NozzleFeed, type PrinterState, PrinterStatus } from "@/models/printer-status"
import type { PrinterCommandEncoded } from "@/services/api/_generated/spooled"
import { renderWithApi } from "@/test/render-with-api"
import { SlotFeed } from "./slot-sheet"

vi.mock("@/config/env", () => ({ env: { VITE_API_URL: "" } }))

vi.mock("@/services/api/api-key", () => ({
	apiKeyStore: { getSnapshot: () => ({ kind: "present", key: "test" }), refuse: () => {} },
}))

const json = (body: unknown) =>
	new Response(JSON.stringify(body), {
		status: 200,
		headers: { "content-type": "application/json" },
	})

// Answers printer control the way the API does: a command starts pending and the test settles it.
class FakeControlApi {
	command: PrinterCommandEncoded | null = null
	readonly posted: Array<{ readonly path: string; readonly body: unknown }> = []

	readonly fetch = async (input: string | URL | Request, init?: RequestInit) => {
		const path = String(input)
		const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined

		if ((init?.method ?? "GET") === "GET") return json({ setUp: true, command: this.command })

		this.posted.push({ path, body })
		this.command = {
			id: "command-1",
			order: { kind: path.endsWith("/load") ? "slot-load" : "slot-unload", slot: body.slot },
			state: "pending",
			error: null,
			requestedAt: new Date().toISOString(),
			settledAt: null,
		}

		return json(this.command)
	}
}

const statusWith = (state: PrinterState, feeds: ReadonlyArray<NozzleFeed>) =>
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
		bed: undefined,
		chamber: undefined,
		leftNozzle: undefined,
		rightNozzle: undefined,
		speed: undefined,
		doorOpen: undefined,
		fans: [],
		queueEntryId: undefined,
		slotLines: [],
		amsUnits: [],
		feeds,
	})

const a2OnLeft = statusWith("idle", [
	{ nozzle: "left-nozzle", slot: "ams1-2" },
	{ nozzle: "right-nozzle", slot: undefined },
])

let api: FakeControlApi

beforeEach(() => {
	api = new FakeControlApi()
	vi.stubGlobal("fetch", api.fetch)
})

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

describe("Load and unload in a slot's sheet", () => {
	it("offers Unload for the slot a nozzle is loaded from", async () => {
		renderWithApi(<SlotFeed slot="A2" status={a2OnLeft} />)

		expect(await screen.findByRole("button", { name: "Unload A2" })).toBeDefined()
	})

	it("offers Load for a slot no nozzle is loaded from", async () => {
		renderWithApi(<SlotFeed slot="Ext" status={a2OnLeft} />)

		expect(await screen.findByRole("button", { name: "Load External spool" })).toBeDefined()
	})

	it("asks once, saying the nozzle heats, and sends nothing when cancelled", async () => {
		renderWithApi(<SlotFeed slot="A3" status={a2OnLeft} />)

		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Load A3" }).hasAttribute("disabled")).toBe(false),
		)
		await userEvent.click(screen.getByRole("button", { name: "Load A3" }))

		const question = screen.getByRole("alertdialog", { name: "Load A3" })

		expect(question.textContent).toContain("The printer heats the nozzle")

		await userEvent.click(screen.getByRole("button", { name: "Cancel" }))

		expect(screen.queryByRole("alertdialog")).toBeNull()
		expect(api.posted).toEqual([])
	})

	it("sends the unload after the question and shows it pending", async () => {
		renderWithApi(<SlotFeed slot="A2" status={a2OnLeft} />)

		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Unload A2" }).hasAttribute("disabled")).toBe(
				false,
			),
		)
		await userEvent.click(screen.getByRole("button", { name: "Unload A2" }))

		const question = screen.getByRole("alertdialog", { name: "Unload A2" })

		await userEvent.click(within(question).getByRole("button", { name: "Unload A2" }))

		expect(api.posted).toEqual([{ path: "/api/printer/control/unload", body: { slot: "A2" } }])
		expect(await screen.findByRole("button", { name: "Unloading A2…" })).toBeDefined()
	})

	it("turns Load off while a print runs", async () => {
		renderWithApi(<SlotFeed slot="A1" status={statusWith("printing", [])} />)

		expect(await screen.findByText("A print is running")).toBeDefined()
		expect(screen.getByRole("button", { name: "Load A1" }).hasAttribute("disabled")).toBe(true)
	})

	it("offers Retry only for a failure that is safe to repeat", async () => {
		api.command = {
			id: "command-1",
			order: { kind: "slot-load", slot: "A1" },
			state: "failed",
			error: {
				kind: "NotConfirmed",
				message: "The printer did not report the filament moved",
				retry: "never",
				fix: "Look at the printer's screen",
			},
			requestedAt: new Date().toISOString(),
			settledAt: new Date().toISOString(),
		}
		renderWithApi(<SlotFeed slot="A1" status={a2OnLeft} />)

		expect(await screen.findByText("The printer did not report the filament moved")).toBeDefined()
		expect(screen.queryByRole("button", { name: "Retry" })).toBeNull()
	})
})
