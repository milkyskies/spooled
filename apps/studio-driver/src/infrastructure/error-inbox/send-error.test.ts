import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { type ErrorReport, sendError } from "./send-error"

// A real HTTP server on loopback, so the client is tested as it runs: one POST, a bearer token, JSON.
type Seen = { readonly authorization: string | null; readonly body: unknown }

const seen: Array<Seen> = []
let server: ReturnType<typeof Bun.serve> | undefined
let base = ""

beforeAll(() => {
	server = Bun.serve({
		port: 0,
		hostname: "127.0.0.1",
		fetch: async (request) => {
			const path = new URL(request.url).pathname

			if (path === "/hang") return new Promise<Response>(() => {})

			seen.push({ authorization: request.headers.get("authorization"), body: await request.json() })

			if (path === "/broken") return new Response("no", { status: 500 })

			return Response.json({ ok: true }, { status: 202 })
		},
	})
	base = `http://127.0.0.1:${server.port}`
})

afterAll(() => {
	server?.stop(true)
})

const report: ErrorReport = {
	project: "spooled",
	eventId: "9b1c0f3e-0000-4000-8000-000000000001",
	fingerprint: "driver:NotConfirmed:print-send",
	kind: "NotConfirmed",
	message: "Studio did not finish the command within 300 seconds",
	fix: "Look at Studio's window to see what it did",
	evidence: "/home/onesc/.local/state/spooled-studio-driver/evidence/1",
}

const TOKEN = "test-token-not-a-secret-0123456789"

describe("sendError", () => {
	it("posts the report as JSON with the bearer token, and resolves on 2xx", async () => {
		await sendError(`${base}/errors`, TOKEN, report)

		const last = seen.at(-1)
		expect(last?.authorization).toBe(`Bearer ${TOKEN}`)
		expect(last?.body).toEqual(report)
	})

	it("rejects on a non-2xx answer, and the error never carries the token", async () => {
		const error = await sendError(`${base}/broken`, TOKEN, report).catch((cause: unknown) => cause)

		expect(error).toBeInstanceOf(Error)
		expect(String(error)).toContain("500")
		expect(String(error)).not.toContain(TOKEN)
	})

	it("rejects when the inbox does not answer in time", async () => {
		const started = Date.now()
		const error = await sendError(`${base}/hang`, TOKEN, report, { timeoutMs: 200 }).catch(
			(cause: unknown) => cause,
		)

		expect(error).toBeInstanceOf(Error)
		expect(String(error)).not.toContain(TOKEN)
		expect(Date.now() - started).toBeLessThan(3000)
	})

	it("rejects when nothing listens, without the token", async () => {
		const error = await sendError("http://127.0.0.1:1/errors", TOKEN, report).catch(
			(cause: unknown) => cause,
		)

		expect(error).toBeInstanceOf(Error)
		expect(String(error)).not.toContain(TOKEN)
	})
})
