// @vitest-environment happy-dom
import { cleanup, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SetOnPrinter } from "@/features/spool/components/set-on-printer"
import { FakeStudioApi } from "@/test/fake-studio-api"
import { renderWithApi } from "@/test/render-with-api"

vi.mock("@/config/env", () => ({ env: { VITE_API_URL: "" } }))

vi.mock("@/services/api/api-key", () => ({
	apiKeyStore: { getSnapshot: () => ({ kind: "present", key: "test" }), refuse: () => {} },
}))

const spoolId = "01902d4e-7a1c-7c3f-bf2a-000000009001"

let api: FakeStudioApi

beforeEach(() => {
	api = new FakeStudioApi()
	vi.stubGlobal("fetch", api.fetch)
})

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

describe("Set on printer too", () => {
	it("sets the spool's slot through Studio by the spool, and says when the printer shows it", async () => {
		const view = renderWithApi(<SetOnPrinter slotName="ams1-2" spoolId={spoolId} />)

		await userEvent.click(await screen.findByRole("button", { name: "Set on printer too · A2" }))

		expect(await screen.findByRole("button", { name: "Setting A2…" })).toBeDefined()
		expect(api.posted("/api/studio/slots")[0]?.body).toEqual({ slot: "A2", spoolId })

		api.settle("confirmed")
		await view.poll()

		expect(await screen.findByText(`A2 is set to ${api.spoolPreset}`)).toBeDefined()
	})

	it("retries by the spool when the printer kept the old filament", async () => {
		const view = renderWithApi(<SetOnPrinter slotName="external" spoolId={spoolId} />)

		await userEvent.click(
			await screen.findByRole("button", { name: "Set on printer too · External spool" }),
		)
		await screen.findByRole("button", { name: "Setting the external spool…" })
		api.settle({
			failure: { kind: "SlotUnchanged", message: "The printer kept PLA in Ext", retry: "safe" },
		})
		await view.poll()
		await userEvent.click(await screen.findByRole("button", { name: "Retry" }))

		expect(api.posted("/api/studio/slots")[1]?.body).toEqual({ slot: "Ext", spoolId })
	})

	it("offers nothing for a slot Studio cannot set", () => {
		renderWithApi(<SetOnPrinter slotName="ams2-1" spoolId={spoolId} />)

		expect(screen.queryByRole("button")).toBeNull()
	})
})
