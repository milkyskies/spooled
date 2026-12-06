import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Redacted, Schema } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import {
	type FakeStudio,
	fakeStudioLayer,
	lightDialogShot,
	makeFakeStudio,
} from "../../test-support/fake-studio"
import { routesLive } from "./server"

const token = "test-token"

// The wire contract spooled relies on: status codes, bodies and the token.
const withServer = <A>(
	studio: FakeStudio,
	use: (send: (path: string, init?: RequestInit) => Promise<Response>) => Promise<A>,
) =>
	Effect.scoped(
		Effect.gen(function* () {
			// One set of services for the whole test, so the command slot and the command list persist across requests.
			const services = yield* Layer.build(fakeStudioLayer(studio))
			const { handler, dispose } = HttpRouter.toWebHandler(
				routesLive(Redacted.make(token)).pipe(
					Layer.provide(Layer.succeedContext(services)),
					Layer.provide(HttpServer.layerServices),
				),
				{ disableLogger: true },
			)

			yield* Effect.addFinalizer(() => Effect.promise(dispose))

			return yield* Effect.promise(() =>
				use((path, init) =>
					handler(
						new Request(`http://localhost${path}`, {
							...init,
							headers: {
								authorization: `Bearer ${token}`,
								"content-type": "application/json",
								...init?.headers,
							},
						}),
						services,
					),
				),
			)
		}),
	)

const post = (body: object): RequestInit => ({ method: "POST", body: JSON.stringify(body) })

const accepted = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }))

const settledStatus = async (
	send: (path: string, init?: RequestInit) => Promise<Response>,
	id: string,
) => {
	let status: unknown = { state: "running" }

	for (let poll = 0; poll < 250 && JSON.stringify(status).includes("running"); poll++) {
		await Bun.sleep(20)
		status = await (await send(`/commands/${id}`)).json()
	}

	return status
}

describe("the driver's HTTP contract", () => {
	it.live("refuses the removed light command as a bad request", () =>
		withServer(makeFakeStudio(), async (send) => {
			const response = await send("/commands", post({ kind: "light", on: false }))

			expect(response.status).toBe(400)
		}),
	)

	it.live("answers 401 without the right token", () =>
		withServer(makeFakeStudio(), async (send) => {
			const missing = await send("/health", { headers: { authorization: "" } })
			const wrong = await send("/commands", {
				...post({ kind: "pause" }),
				headers: { authorization: "Bearer nope" },
			})

			expect([missing.status, wrong.status]).toEqual([401, 401])
		}),
	)

	it.live("reports health with a null printer when Studio is missing", () =>
		withServer(makeFakeStudio({ running: false }), async (send) => {
			const response = await send("/health")

			expect(await response.json()).toEqual({
				studio: "missing",
				signedIn: false,
				printer: null,
				controls: {
					pause: "missing",
					resume: "missing",
					stop: "missing",
					print: "missing",
					presets: "missing",
					slots: "missing",
					speed: "missing",
					temperatures: "missing",
					load: "missing",
					unload: "missing",
				},
				camera: "unknown",
				unsavedPrompt: "unknown",
				failure: null,
			})
		}),
	)

	it.live(
		"answers health 200 with Studio missing on Linux, and a command 503 whose fix names ceres' session unit and not the Mac",
		() =>
			withServer(makeFakeStudio({ running: false, linux: true }), async (send) => {
				const health = await send("/health")
				const command = await send("/commands", post({ kind: "stop" }))
				const body = Schema.decodeUnknownSync(
					Schema.Struct({ error: Schema.Struct({ kind: Schema.String, fix: Schema.String }) }),
				)(await command.json())

				expect(health.status).toBe(200)
				expect(await health.json()).toMatchObject({ studio: "missing", failure: null })
				expect(command.status).toBe(503)
				expect(body.error.kind).toBe("StudioMissing")
				expect(body.error.fix).toContain("systemctl --user restart spooled-studio-session")
				expect(body.error.fix).not.toContain("Mac")
			}),
	)

	it.live("accepts a command with 202 and reports it sent without an error", () =>
		withServer(makeFakeStudio(), async (send) => {
			const accepted = await send("/commands", post({ kind: "pause" }))
			const { id } = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }))(
				await accepted.json(),
			)

			expect(accepted.status).toBe(202)

			let status: unknown = { state: "running" }

			for (let poll = 0; poll < 200 && JSON.stringify(status).includes("running"); poll++) {
				await Bun.sleep(1)
				status = await (await send(`/commands/${id}`)).json()
			}

			expect(status).toEqual({ state: "sent" })
		}),
	)

	it.live(
		"answers a finished print-prepare with the mapping and prepareId, and refuses plate 0",
		() =>
			withServer(makeFakeStudio(), async (send) => {
				const badPlate = await send(
					"/commands",
					post({ kind: "print-prepare", fileUrl: "https://spooled.example/f.3mf", plate: 0 }),
				)
				const accepted = await send(
					"/commands",
					post({ kind: "print-prepare", fileUrl: "https://spooled.example/f.3mf", plate: 1 }),
				)
				const { id } = Schema.decodeUnknownSync(Schema.Struct({ id: Schema.String }))(
					await accepted.json(),
				)

				let status: unknown = { state: "running" }

				for (let poll = 0; poll < 200 && JSON.stringify(status).includes("running"); poll++) {
					await Bun.sleep(1)
					status = await (await send(`/commands/${id}`)).json()
				}

				expect([badPlate.status, accepted.status]).toEqual([400, 202])
				expect(status).toEqual({
					state: "sent",
					mapping: [
						{ filament: "PLA", colourHex: "#d32f2f", slot: "A2" },
						{ filament: "PETG", colourHex: "#161616", slot: "Ext" },
					],
					prepareId: expect.any(String),
				})
			}),
	)

	it.live("answers 409 while another command runs and 503 when Studio is missing", () =>
		Effect.gen(function* () {
			const busy = yield* withServer(
				makeFakeStudio({ dialogOnPress: new Map([[2, lightDialogShot]]), dialogCloses: false }),
				async (send) => {
					await send("/commands", post({ kind: "stop" }))
					const second = await send("/commands", post({ kind: "pause" }))

					return { status: second.status, body: await second.json() }
				},
			)
			const missing = yield* withServer(makeFakeStudio({ running: false }), async (send) => {
				const response = await send("/commands", post({ kind: "stop" }))

				return { status: response.status, body: await response.json() }
			})

			expect(busy).toEqual({
				status: 409,
				body: {
					_tag: "CommandBusy",
					error: {
						kind: "Busy",
						message: "Another command is still running in Studio",
						retry: "safe",
						fix: "Wait a few seconds and send the command again",
					},
				},
			})
			expect(missing).toEqual({
				status: 503,
				body: {
					_tag: "StudioUnavailable",
					error: {
						kind: "StudioMissing",
						message: "Bambu Studio is not running",
						retry: "after-fix",
						fix: "Start Bambu Studio on the Mac, sign in, and leave its main window open",
						detail: {
							screenshot: "/evidence/refused/main.png",
							tree: "/evidence/refused/main.tree.md",
						},
					},
				},
			})
		}),
	)
	it.live(
		"answers health with Busy while a hung command holds Studio, and frees Studio once the command times out",
		() => {
			const studio = makeFakeStudio({ hangs: new Set(["press"]) })

			return withServer(studio, async (send) => {
				const first = await send("/commands", post({ kind: "pause" }))
				const { id } = accepted(await first.json())

				await Bun.sleep(100)

				const asked = Date.now()
				const during = await (await send("/health")).json()
				const waited = Date.now() - asked
				const status = await settledStatus(send, id)

				studio.hangs.clear()

				const after = await (await send("/health")).json()
				const next = await send("/commands", post({ kind: "pause" }))

				expect(first.status).toBe(202)
				expect(waited).toBeLessThan(1000)
				expect(during).toMatchObject({
					studio: "unknown",
					failure: { kind: "Busy", retry: "safe" },
				})
				expect(status).toMatchObject({ state: "failed", error: { kind: "NotConfirmed" } })
				expect(after).toMatchObject({ studio: "running", failure: null })
				expect(next.status).toBe(202)
			})
		},
	)

	it.live(
		"answers health when a step of the check hangs, and the next check and command still answer",
		() => {
			const studio = makeFakeStudio({ hangs: new Set(["findApp"]) })

			return withServer(studio, async (send) => {
				const hung = await (await send("/health")).json()

				studio.hangs.clear()

				const after = await (await send("/health")).json()
				const next = await send("/commands", post({ kind: "pause" }))

				expect(hung).toMatchObject({
					studio: "unknown",
					failure: {
						kind: "NotConfirmed",
						message: "The self-check did not finish within 1 seconds",
					},
				})
				expect(after).toMatchObject({ studio: "running", failure: null })
				expect(next.status).toBe(202)
			})
		},
	)

	it.live("frees the command slot when the caller gives up before the command is accepted", () => {
		const studio = makeFakeStudio({ hangs: new Set(["findApp"]) })

		return withServer(studio, async (send) => {
			const abandoned = await send("/commands", {
				...post({ kind: "pause" }),
				signal: AbortSignal.timeout(100),
			})

			studio.hangs.clear()
			await Bun.sleep(50)

			const next = await send("/commands", post({ kind: "pause" }))

			expect(abandoned.status).toBe(499)
			expect(next.status).toBe(202)
		})
	})

	it.live("compares presets with Studio's user folder by preset and key", () =>
		withServer(
			makeFakeStudio({
				presetFiles: [
					{ name: "PLA white", settings: { nozzle_temperature: ["215", "215"] } },
					{ name: "PETG black", settings: { nozzle_temperature: ["240"] } },
				],
			}),
			async (send) => {
				const response = await send(
					"/presets/compare",
					post({
						presets: [
							{ name: "PLA white", settings: { nozzle_temperature: "215.0" } },
							{ name: "PETG black", settings: { nozzle_temperature: ["250"] } },
							{ name: "ASA grey", settings: {} },
						],
					}),
				)

				expect(response.status).toBe(200)
				expect(await response.json()).toEqual({
					missing: ["ASA grey"],
					differing: [{ name: "PETG black", keys: ["nozzle_temperature"] }],
				})
			},
		),
	)
})
