import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFailure } from "@/services/api/api-failure"
import { apiFetch } from "@/services/api/api-fetch"
import fixture from "@/test/failure-fixture.json"

vi.mock("@/config/env", () => ({ env: { VITE_API_URL: "" } }))

vi.mock("@/services/api/api-key", () => ({
	apiKeyStore: { getSnapshot: () => ({ kind: "present", key: "test" }) },
}))

const answer = (body: BodyInit, contentType: string, status = 200) =>
	vi.stubGlobal(
		"fetch",
		async () => new Response(body, { status, headers: { "content-type": contentType } }),
	)

const rejection = (request: Promise<unknown>) =>
	request.then(
		() => expect.unreachable("the request should have failed"),
		(error: unknown) => error,
	)

describe("apiFetch", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("returns a picture as a blob with its bytes unchanged", async () => {
		const bytes = new Uint8Array([0x89, 0x50, 0xff, 0x00])
		answer(bytes, "image/png")

		const picture = await apiFetch<Blob>("/picture", {})

		expect(picture.type).toBe("image/png")
		expect(new Uint8Array(await picture.arrayBuffer())).toEqual(bytes)
	})

	it("returns the parsed JSON body", async () => {
		answer('{"slug":"hook"}', "application/json")

		expect(await apiFetch<unknown>("/design", {})).toEqual({ slug: "hook" })
	})

	it.each(fixture.map(({ status, failure }) => [failure.kind, status, failure] as const))(
		"rejects %s with the Failure the API sent and its status",
		async (_kind, status, failure) => {
			answer(JSON.stringify(failure), "application/json", status)

			const error = await rejection(apiFetch("/fails", {}))

			expect(error).toBeInstanceOf(ApiFailure)
			expect(error).toMatchObject({ status, failure, message: failure.message })
		},
	)

	it("turns an answer of an unknown shape into a visible UnreadableAnswer failure", async () => {
		answer('{"_tag":"SomethingOld","reason":"no"}', "application/json", 409)

		const error = await rejection(apiFetch("/fails", {}))

		expect(error).toMatchObject({
			status: 409,
			failure: {
				kind: "UnreadableAnswer",
				retry: "after-fix",
				detail: { status: 409, body: { _tag: "SomethingOld", reason: "no" } },
			},
		})
	})

	it("turns a proxy's page into a failure that is safe to retry", async () => {
		answer("<html>Bad Gateway</html>", "text/html", 502)

		const error = await rejection(apiFetch("/fails", {}))

		expect(error).toMatchObject({
			status: 502,
			failure: { kind: "UnreadableAnswer", retry: "safe" },
		})
	})

	it("turns a request that never reached spooled into an Unreachable failure", async () => {
		vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("Failed to fetch")))

		const error = await rejection(apiFetch("/design", {}))

		expect(error).toMatchObject({ status: 0, failure: { kind: "Unreachable", retry: "safe" } })
	})
})
