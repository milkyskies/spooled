import type {
	DriverFailure,
	PresetSyncStatusEncoded,
	StudioJobEncoded,
} from "@/services/api/_generated/spooled"

type Connection = "connected" | "not-set-up" | "unreachable"

interface Sent {
	readonly method: string
	readonly path: string
	readonly body: unknown
}

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	})

const unreachable: DriverFailure = {
	kind: "DriverUnreachable",
	message: "spooled cannot reach the Studio driver",
	retry: "safe",
}

const notSetUp = {
	kind: "PrinterControlNotSetUp",
	message: "Printer control is not set up",
	retry: "after-fix",
}

// Answers the Studio routes the way the API does: a job starts pending and the test settles it.
export class FakeStudioApi {
	connection: Connection = "connected"
	leftOver: Array<string> = []
	studioFilaments: Array<string> = []
	// The preset spooled picks for a spool named in a slot-set.
	spoolPreset = "PETG black @BBL X2D 0.4 nozzle"
	job: StudioJobEncoded | null = null
	refusal: string | undefined = undefined
	presetSync: PresetSyncStatusEncoded | null = null
	readonly sent: Array<Sent> = []
	private readonly slotWrites = new Map<string, StudioJobEncoded>()

	settle(outcome: { readonly failure: DriverFailure } | "confirmed") {
		// biome-ignore lint/plugin: a thrown error is how a test helper fails the test.
		if (this.job === null) throw new Error("No job to settle")

		this.job = {
			...this.job,
			state: outcome === "confirmed" ? "confirmed" : "failed",
			error: outcome === "confirmed" ? null : outcome.failure,
			settledAt: new Date().toISOString(),
		}

		if (this.job.kind === "slot-set" && this.job.slot !== null)
			this.slotWrites.set(this.job.slot, this.job)
	}

	posted(path: string) {
		return this.sent.filter((each) => each.method === "POST" && each.path === path)
	}

	readonly fetch = async (input: string | URL | Request, init?: RequestInit) => {
		const path = String(input)
		const method = init?.method ?? "GET"
		const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined

		this.sent.push({ method, path, body })

		if (method === "GET") return this.read(path)

		return this.start(path, body)
	}

	private read(path: string) {
		switch (path) {
			case "/api/studio/job":
				return json(200, this.job)
			case "/api/studio/slots":
				return json(200, [...this.slotWrites.values()])
			case "/api/studio/presets/sync":
				return json(200, this.presetSync)
			case "/api/filaments/studio":
				return json(
					200,
					this.studioFilaments.map((name) => ({ name })),
				)
			case "/api/studio/presets":
				if (this.connection === "not-set-up") return json(503, notSetUp)

				if (this.connection === "unreachable") return json(503, unreachable)

				return json(200, { listed: [], held: [], leftOver: this.leftOver })
			default:
				return json(404, {})
		}
	}

	private start(path: string, body: unknown) {
		if (this.connection === "not-set-up") return json(503, notSetUp)

		if (this.refusal !== undefined)
			return json(409, { kind: "StudioJobRefused", message: this.refusal, retry: "after-fix" })

		const job = this.jobFor(path, body)

		if (job === undefined) return json(404, {})

		this.job = job

		if (job.kind === "slot-set" && job.slot !== null) this.slotWrites.set(job.slot, job)

		return json(200, job)
	}

	private jobFor(path: string, body: unknown): StudioJobEncoded | undefined {
		const base = {
			id: `job-${this.sent.length}`,
			state: "pending" as const,
			readBack: null,
			error: null,
			requestedAt: new Date().toISOString(),
			settledAt: null,
		}
		const fields = typeof body === "object" && body !== null ? body : {}
		const text = (key: string) => (key in fields ? String(Reflect.get(fields, key)) : "")

		switch (path) {
			case "/api/studio/presets/import":
				return { ...base, kind: "presets-import", presets: [], slot: null }
			case "/api/studio/presets/delete": {
				const names: unknown = Reflect.get(fields, "names")

				return {
					...base,
					kind: "presets-delete",
					presets: Array.isArray(names) ? names.map(String) : [],
					slot: null,
				}
			}
			case "/api/studio/slots": {
				const slot = text("slot")

				if (slot !== "A1" && slot !== "A2" && slot !== "A3" && slot !== "A4" && slot !== "Ext")
					return undefined

				const spoolId = text("spoolId")
				const readBack =
					spoolId === ""
						? null
						: {
								spoolId,
								wanted: {
									filamentId: "P0000001",
									material: null,
									nozzleMinC: null,
									nozzleMaxC: null,
								},
								before: null,
								reported: null,
							}

				return {
					...base,
					kind: "slot-set",
					presets: [spoolId === "" ? text("preset") : this.spoolPreset],
					slot,
					readBack,
				}
			}
			default:
				return undefined
		}
	}
}
