import { afterEach, describe, expect, it, vi } from "vitest"
import { apiFetch } from "@/services/api/api-fetch"

vi.mock("@/config/env", () => ({ env: { VITE_API_URL: "" } }))

vi.mock("@/services/api/api-key", () => ({
	apiKeyStore: { getSnapshot: () => ({ kind: "present", key: "test" }) },
}))

const answer = (body: BodyInit, contentType: string) =>
	vi.stubGlobal(
		"fetch",
		async () => new Response(body, { headers: { "content-type": contentType } }),
	)

describe("apiFetch", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("returns a picture as a blob with its bytes unchanged", async () => {
		const bytes = new Uint8Array([0x89, 0x50, 0xff, 0x00])
		answer(bytes, "image/png")

		const response = await apiFetch<{ data: Blob }>("/picture", {})

		expect(response.data.type).toBe("image/png")
		expect(new Uint8Array(await response.data.arrayBuffer())).toEqual(bytes)
	})

	it("still parses JSON", async () => {
		answer('{"slug":"hook"}', "application/json")

		const response = await apiFetch<{ data: unknown }>("/design", {})

		expect(response.data).toEqual({ slug: "hook" })
	})
})
