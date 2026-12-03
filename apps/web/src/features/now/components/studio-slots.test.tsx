// @vitest-environment happy-dom
import { cleanup, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { StudioSlots } from "@/features/now/components/studio-slots"
import { FakeStudioApi } from "@/test/fake-studio-api"
import { renderWithApi } from "@/test/render-with-api"

vi.mock("@/config/env", () => ({ env: { VITE_API_URL: "" } }))

vi.mock("@/services/api/api-key", () => ({
	apiKeyStore: { getSnapshot: () => ({ kind: "present", key: "test" }), refuse: () => {} },
	ApiKeyRefused: class extends Error {},
}))

const black = "PETG black @BBL X2D 0.4 nozzle"

let api: FakeStudioApi

beforeEach(() => {
	api = new FakeStudioApi()
	api.studioFilaments = ["PLA white @BBL X2D 0.4 nozzle", black]
	vi.stubGlobal("fetch", api.fetch)
})

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

const setA2ToBlack = async () => {
	const view = renderWithApi(<StudioSlots />)

	await userEvent.click(await screen.findByRole("button", { name: "Set filament · A2" }))
	await userEvent.click(await screen.findByRole("button", { name: black }))

	return view
}

describe("Set filament", () => {
	it("offers every AMS slot and the external spool", async () => {
		renderWithApi(<StudioSlots />)

		for (const slot of ["A1", "A2", "A3", "A4", "External spool"])
			expect(await screen.findByRole("button", { name: `Set filament · ${slot}` })).toBeDefined()
	})

	it("lists spooled's studio presets and sends nothing when cancelled", async () => {
		renderWithApi(<StudioSlots />)

		await userEvent.click(await screen.findByRole("button", { name: "Set filament · A3" }))

		expect(screen.getByRole("dialog", { name: "Filament for A3" })).toBeDefined()
		expect(await screen.findByRole("button", { name: black })).toBeDefined()

		await userEvent.click(screen.getByRole("button", { name: "Cancel" }))

		expect(screen.queryByRole("dialog")).toBeNull()
		expect(api.posted("/api/studio/slots")).toHaveLength(0)
	})

	it("shows Setting A2… and holds every slot while it waits for the printer", async () => {
		await setA2ToBlack()

		expect(await screen.findByRole("button", { name: "Setting A2…" })).toHaveProperty(
			"disabled",
			true,
		)
		expect(screen.getByRole("button", { name: "Set filament · A1" })).toHaveProperty(
			"disabled",
			true,
		)
		expect(api.posted("/api/studio/slots")[0]?.body).toEqual({ slot: "A2", preset: black })
	})

	it("says the slot is set once the printer reports it", async () => {
		const view = await setA2ToBlack()

		await screen.findByRole("button", { name: "Setting A2…" })
		api.settle("confirmed")
		await view.poll()

		expect(await screen.findByText(`A2 is set to ${black}`)).toBeDefined()
		expect(screen.getByRole("button", { name: "Set filament · A2" })).toHaveProperty(
			"disabled",
			false,
		)
	})

	it("offers Retry when the printer did not report it in time", async () => {
		const view = await setA2ToBlack()

		await screen.findByRole("button", { name: "Setting A2…" })
		api.settle({
			failure: {
				kind: "NotConfirmed",
				message: `The printer did not report A2 as ${black}`,
				retry: "safe",
				fix: "Look at the slot on the printer's screen; if it still shows the old filament, try again",
			},
		})
		await view.poll()

		expect(await screen.findByText(`The printer did not report A2 as ${black}`)).toBeDefined()

		await userEvent.click(screen.getByRole("button", { name: "Retry" }))

		await waitFor(() => expect(api.posted("/api/studio/slots")).toHaveLength(2))
		expect(api.posted("/api/studio/slots")[1]?.body).toEqual({ slot: "A2", preset: black })
	})

	it("shows the fix and no Retry when the printer refused", async () => {
		const view = await setA2ToBlack()

		await screen.findByRole("button", { name: "Setting A2…" })
		api.settle({
			failure: {
				kind: "PrinterRefused",
				message: "Setting slots while printing is not supported",
				retry: "after-fix",
				fix: "Wait for the print to finish",
			},
		})
		await view.poll()

		expect(await screen.findByText("Wait for the print to finish")).toBeDefined()
		expect(screen.queryByRole("button", { name: "Retry" })).toBeNull()
	})

	it("names the external spool while setting it", async () => {
		renderWithApi(<StudioSlots />)

		await userEvent.click(
			await screen.findByRole("button", { name: "Set filament · External spool" }),
		)
		await userEvent.click(await screen.findByRole("button", { name: black }))

		expect(await screen.findByRole("button", { name: "Setting the external spool…" })).toBeDefined()
		expect(api.posted("/api/studio/slots")[0]?.body).toEqual({ slot: "Ext", preset: black })
	})
})

describe("Not connected", () => {
	it("says so and offers no slot buttons when the server has no driver", async () => {
		api.connection = "not-set-up"
		renderWithApi(<StudioSlots />)

		expect(await screen.findByText("Bambu Studio on the Mac is not connected")).toBeDefined()
		expect(screen.queryByRole("button")).toBeNull()
	})

	it("says so and offers no slot buttons when the driver does not answer", async () => {
		api.connection = "unreachable"
		renderWithApi(<StudioSlots />)

		expect(await screen.findByText("Bambu Studio on the Mac is not connected")).toBeDefined()
		expect(screen.queryByRole("button")).toBeNull()
	})
})
