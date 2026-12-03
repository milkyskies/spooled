// @vitest-environment happy-dom
import { cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { StudioPresetsPanel } from "@/features/shelf/components/studio-presets-panel"
import { FakeStudioApi } from "@/test/fake-studio-api"
import { renderWithApi } from "@/test/render-with-api"

vi.mock("@/config/env", () => ({ env: { VITE_API_URL: "" } }))

vi.mock("@/services/api/api-key", () => ({
	apiKeyStore: { getSnapshot: () => ({ kind: "present", key: "test" }), refuse: () => {} },
	ApiKeyRefused: class extends Error {},
}))

let api: FakeStudioApi

const unreachableFailure = {
	kind: "DriverUnreachable",
	message: "The Mac with Bambu Studio is not reachable",
	retry: "safe",
	fix: "Check that the Mac is awake and the Studio driver runs on it",
} as const

beforeEach(() => {
	api = new FakeStudioApi()
	vi.stubGlobal("fetch", api.fetch)
})

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

const syncButton = () => screen.findByRole("button", { name: "Sync now" })

const startSync = async () => {
	const view = renderWithApi(<StudioPresetsPanel />)

	await userEvent.click(await syncButton())
	await screen.findByRole("button", { name: "Syncing…" })

	return view
}

describe("Sync now", () => {
	it("shows Syncing… and stays disabled while the import runs", async () => {
		await startSync()

		expect(screen.getByRole("button", { name: "Syncing…" })).toHaveProperty("disabled", true)
		expect(api.posted("/api/studio/presets/import")).toHaveLength(1)
	})

	it("says the presets are synced once Studio's folder holds them", async () => {
		const view = await startSync()

		api.settle("confirmed")
		await view.poll()

		expect(await screen.findByText("Presets synced to Studio")).toBeDefined()
		expect(await syncButton()).toHaveProperty("disabled", false)
	})

	it("offers Retry for a safe failure and sends the import again", async () => {
		const view = await startSync()

		api.settle({
			failure: {
				kind: "NotConfirmed",
				message: "Studio never showed the imported presets",
				retry: "safe",
				fix: "Look at Studio's window, then try again",
			},
		})
		await view.poll()

		expect(await screen.findByText("Studio never showed the imported presets")).toBeDefined()
		expect(screen.getByText("Look at Studio's window, then try again")).toBeDefined()

		await userEvent.click(screen.getByRole("button", { name: "Retry" }))

		await waitFor(() => expect(api.posted("/api/studio/presets/import")).toHaveLength(2))
	})

	it("shows the fix and no Retry when the failure needs a fix first", async () => {
		const view = await startSync()

		api.settle({
			failure: {
				kind: "DialogOpen",
				message: "Studio shows a dialog the driver cannot answer",
				retry: "after-fix",
				fix: "Close the dialog in Studio",
			},
		})
		await view.poll()

		expect(await screen.findByText("Close the dialog in Studio")).toBeDefined()
		expect(screen.queryByRole("button", { name: "Retry" })).toBeNull()
	})

	it("says the Mac is not connected when a job cannot reach the driver", async () => {
		const view = await startSync()

		api.settle({
			failure: { kind: "DriverUnreachable", message: "fetch failed", retry: "safe" },
		})
		await view.poll()

		expect(await screen.findByText("Bambu Studio on the Mac is not connected")).toBeDefined()
		expect(screen.queryByText("fetch failed")).toBeNull()
	})

	it("shows the server's refusal under the button", async () => {
		api.refusal = "spooled lists no studio filaments to import"
		renderWithApi(<StudioPresetsPanel />)

		await userEvent.click(await syncButton())

		expect(await screen.findByText("spooled lists no studio filaments to import")).toBeDefined()
	})
})

describe("Not connected", () => {
	it("hides the actions when the server has no Studio driver", async () => {
		api.connection = "not-set-up"
		renderWithApi(<StudioPresetsPanel />)

		expect(await screen.findByText("Bambu Studio on the Mac is not connected")).toBeDefined()
		expect(screen.queryByRole("button")).toBeNull()
	})

	it("hides the actions when the driver does not answer", async () => {
		api.connection = "unreachable"
		renderWithApi(<StudioPresetsPanel />)

		expect(await screen.findByText("Bambu Studio on the Mac is not connected")).toBeDefined()
		expect(screen.queryByRole("button")).toBeNull()
	})
})

describe("Remove a left-over preset", () => {
	const leftOver = "PLA old red @BBL X2D 0.4 nozzle"

	const confirmRemove = async () => {
		api.leftOver = [leftOver]
		const view = renderWithApi(<StudioPresetsPanel />)

		await userEvent.click(await screen.findByRole("button", { name: "Remove" }))

		const sheet = screen.getByRole("dialog", { name: "Remove preset" })

		expect(sheet.textContent).toContain(leftOver)

		await userEvent.click(screen.getByRole("button", { name: "Remove from Studio" }))

		return view
	}

	it("asks first and sends nothing when the owner keeps it", async () => {
		api.leftOver = [leftOver]
		renderWithApi(<StudioPresetsPanel />)

		await userEvent.click(await screen.findByRole("button", { name: "Remove" }))
		await userEvent.click(screen.getByRole("button", { name: "Keep it" }))

		expect(screen.queryByRole("dialog")).toBeNull()
		expect(api.posted("/api/studio/presets/delete")).toHaveLength(0)
	})

	it("deletes only that preset and shows Removing… while it runs", async () => {
		await confirmRemove()

		expect(await screen.findByRole("button", { name: "Removing…" })).toHaveProperty(
			"disabled",
			true,
		)
		expect(screen.getByRole("button", { name: "Sync now" })).toHaveProperty("disabled", true)
		expect(api.posted("/api/studio/presets/delete")[0]?.body).toEqual({ names: [leftOver] })
	})

	it("says the preset is gone once Studio's folder lost it", async () => {
		const view = await confirmRemove()

		api.settle("confirmed")
		api.leftOver = []
		await view.poll()

		expect(await screen.findByText(`Removed ${leftOver} from Studio`)).toBeDefined()
		expect(screen.queryByRole("button", { name: "Remove" })).toBeNull()
	})

	it("offers Retry for a safe failure", async () => {
		const view = await confirmRemove()

		api.settle({
			failure: { kind: "NotConfirmed", message: "The preset file is still there", retry: "safe" },
		})
		await view.poll()
		await userEvent.click(await screen.findByRole("button", { name: "Retry" }))

		await waitFor(() => expect(api.posted("/api/studio/presets/delete")).toHaveLength(2))
	})

	it("shows the fix and no Retry for a selection mismatch", async () => {
		const view = await confirmRemove()

		api.settle({
			failure: {
				kind: "SelectionMismatch",
				message: "Studio ticked other presets than asked. Nothing was deleted.",
				retry: "after-fix",
				fix: "Open Batch Preset Management and untick every preset",
			},
		})
		await view.poll()

		expect(
			await screen.findByText("Open Batch Preset Management and untick every preset"),
		).toBeDefined()
		expect(screen.queryByRole("button", { name: "Retry" })).toBeNull()
	})
})

describe("The presets' sync status", () => {
	const checked = (
		state: "in-sync" | "syncing",
		differences: Array<{ preset: string; keys: Array<string> }>,
	) => ({
		state,
		lastCheck: { at: new Date(2026, 11, 3, 14, 5).toISOString(), differences },
		lastImport: null,
		lastFailure: null,
	})

	it("says the presets are in sync and when spooled last checked", async () => {
		api.presetSync = checked("in-sync", [])
		renderWithApi(<StudioPresetsPanel />)

		expect(await screen.findByText("Studio presets: in sync · checked 14:05")).toBeDefined()
	})

	it("names the changed preset while the sync imports it", async () => {
		api.presetSync = checked("syncing", [
			{ preset: "PETG white @BBL X2D 0.4 nozzle", keys: ["nozzle_temperature"] },
		])
		renderWithApi(<StudioPresetsPanel />)

		expect(
			await screen.findByText("Out of date: PETG white @BBL X2D 0.4 nozzle changed · syncing…"),
		).toBeDefined()
	})

	it("says a sleeping Mac will sync when it wakes", async () => {
		api.presetSync = {
			...checked("in-sync", []),
			state: "failed",
			lastFailure: {
				at: new Date().toISOString(),
				trigger: "hourly",
				error: unreachableFailure,
				waiting: true,
			},
		}
		renderWithApi(<StudioPresetsPanel />)

		expect(await screen.findByText("Mac asleep, will sync when it wakes")).toBeDefined()
	})

	it("shows the failure's message and fix when the sync needs a fix", async () => {
		api.presetSync = {
			...checked("in-sync", []),
			state: "failed",
			lastFailure: {
				at: new Date().toISOString(),
				trigger: "filament-changed",
				error: {
					kind: "BadRequest",
					message: "PETG white has no temperature limits in spooled",
					retry: "after-fix",
					fix: "Fix the studio filament in spooled; the change syncs it",
				},
				waiting: false,
			},
		}
		renderWithApi(<StudioPresetsPanel />)

		expect(await screen.findByText("PETG white has no temperature limits in spooled")).toBeDefined()
		expect(
			screen.getByText("Fix the studio filament in spooled; the change syncs it"),
		).toBeDefined()
	})

	it("counts the left-over presets above their Remove buttons", async () => {
		api.leftOver = ["PLA old red @BBL X2D 0.4 nozzle", "PLA old blue @BBL X2D 0.4 nozzle"]
		renderWithApi(<StudioPresetsPanel />)

		expect(await screen.findByText("2 left-over presets in Studio")).toBeDefined()
		expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(2)
	})
})
