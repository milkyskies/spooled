import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { settleRestartedCommands } from "../../application/use-case/settle-restarted-commands"
import { didNotStart } from "../../application/use-case/start-print"
import type { DriverFailure } from "../../domain/models/driver-failure"
import { notConfirmed } from "../../domain/models/driver-failure"
import { PrintStart } from "../../domain/models/print-start"
import { PrinterCommand } from "../../domain/models/printer-command"
import { QueueEntryId } from "../../domain/models/queue-entry"
import { SlotReadBack, SlotWanted } from "../../domain/models/slot-read-back"
import { SpoolId } from "../../domain/models/spool"
import { StudioJob } from "../../domain/models/studio-job"
import { PrintStarts } from "../../domain/services/print-starts"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { StudioJobs } from "../../domain/services/studio-jobs"
import { PrinterCommandsLive, PrintStartsLive, StudioJobsLive } from "./command-store"
import { emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const requestedAt = new Date("2026-12-04T08:00:00Z")

const slotSet = (id: string, slot: "A1" | "A2") =>
	new StudioJob({
		id,
		kind: "slot-set",
		state: "pending",
		presets: ["Spooled PETG"],
		slot: Option.some(slot),
		readBack: Option.some(
			new SlotReadBack({
				spoolId: Option.some(SpoolId.make("0b1f9b2c-6b0c-4f39-9a5e-0d6b0b7f2a10")),
				wanted: new SlotWanted({
					filamentId: "P80e8cc0",
					material: Option.some("PETG"),
					nozzleMinC: Option.some(230),
					nozzleMaxC: Option.some(260),
				}),
				before: Option.none(),
				reported: Option.none(),
			}),
		),
		error: Option.none(),
		requestedAt,
		settledAt: Option.none(),
	})

const pause = new PrinterCommand({
	id: "command-1",
	order: { kind: "pause" },
	state: "pending",
	error: Option.none(),
	requestedAt,
	settledAt: Option.none(),
})

const start = new PrintStart({
	id: "start-1",
	queueEntryId: QueueEntryId.make("5d0f6a52-0f3f-4a0e-9d55-2a4a8f6d1c11"),
	plateName: "coupon",
	state: "starting",
	error: Option.none(),
	mismatches: [],
	requestedAt,
	settledAt: Option.none(),
	sentAt: Option.some(new Date("2026-12-04T08:00:05Z")),
	runFirstSeenAt: Option.none(),
})

type Settled = {
	readonly state: string
	readonly error: Option.Option<DriverFailure>
	readonly settledAt: Option.Option<Date>
}

const outcome = (record: Option.Option<Settled>) =>
	Option.map(record, ({ state, error, settledAt }) => ({
		state,
		kind: Option.map(error, ({ kind }) => kind),
		message: Option.map(error, ({ message }) => message),
		settled: Option.isSome(settledAt),
	}))

// Each provide builds the stores anew, as a restart of the server does.
const StoresLive = Layer.mergeAll(StudioJobsLive, PrinterCommandsLive, PrintStartsLive)
const afterRestart = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
	effect.pipe(Effect.provide(StoresLive, { local: true }))

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"commands across restarts, against Postgres",
	() => {
		layer(TestLive)((it) => {
			it.effect("keeps a settled slot-set and the latest write of each slot across a restart", () =>
				Effect.gen(function* () {
					yield* emptyDatabase

					const settledAt = new Date("2026-12-04T08:00:09Z")

					yield* afterRestart(
						StudioJobs.use((jobs) =>
							Effect.gen(function* () {
								expect(yield* jobs.begin(slotSet("job-1", "A2"))).toBe(true)
								yield* jobs.settle(
									"job-1",
									(pending) =>
										new StudioJob({
											...pending,
											state: "confirmed",
											settledAt: Option.some(settledAt),
										}),
								)
							}),
						),
					)

					const { latest, writes } = yield* afterRestart(
						StudioJobs.use((jobs) => Effect.all({ latest: jobs.latest, writes: jobs.slotWrites })),
					)
					const confirmed = new StudioJob({
						...slotSet("job-1", "A2"),
						state: "confirmed",
						settledAt: Option.some(settledAt),
					})

					expect(latest).toStrictEqual(Option.some(confirmed))
					expect(writes).toStrictEqual([confirmed])
				}),
			)

			it.effect("refuses a second job while one is pending", () =>
				Effect.gen(function* () {
					yield* emptyDatabase

					const [first, second] = yield* afterRestart(
						StudioJobs.use((jobs) =>
							Effect.all([jobs.begin(slotSet("job-1", "A1")), jobs.begin(slotSet("job-2", "A2"))]),
						),
					)

					expect([first, second]).toStrictEqual([true, false])
				}),
			)

			it.effect("settles what a restart left waiting as ServerRestarted", () =>
				Effect.gen(function* () {
					yield* emptyDatabase
					yield* afterRestart(
						Effect.gen(function* () {
							yield* StudioJobs.use((jobs) => jobs.begin(slotSet("job-1", "A1")))
							yield* PrinterCommands.use((commands) => commands.begin(pause))
							yield* PrintStarts.use((starts) => starts.begin(start))
						}),
					)

					yield* afterRestart(settleRestartedCommands)

					const { job, command, started } = yield* afterRestart(
						Effect.all({
							job: StudioJobs.use((jobs) => jobs.latest),
							command: PrinterCommands.use((commands) => commands.latest),
							started: PrintStarts.use((starts) => starts.latest),
						}),
					)
					const failures = [outcome(job), outcome(command), outcome(started)]
					const restarted = Option.some({
						state: "failed",
						kind: Option.some("ServerRestarted"),
						message: Option.some("spooled restarted before the printer confirmed this"),
						settled: true,
					})

					expect(failures).toStrictEqual([restarted, restarted, restarted])
					expect(
						Option.flatMap(job, ({ error }) => error).pipe(Option.map(({ retry }) => retry)),
					).toStrictEqual(Option.some("safe"))
					expect(
						yield* afterRestart(StudioJobs.use((jobs) => jobs.begin(slotSet("job-2", "A1")))),
					).toBe(true)
				}),
			)
			it.effect("links a run to a start that failed after Send, once, across a restart", () =>
				Effect.gen(function* () {
					yield* emptyDatabase
					const failedAt = new Date("2026-12-04T08:01:05Z")
					const firstSeenAt = new Date("2026-12-04T08:00:20Z")
					const linkedAt = new Date("2026-12-04T08:01:30Z")

					yield* afterRestart(
						PrintStarts.use((starts) =>
							Effect.gen(function* () {
								yield* starts.begin(start)
								yield* starts.update(
									start.id,
									(current) =>
										new PrintStart({
											...current,
											state: "failed",
											error: Option.some(
												notConfirmed(didNotStart, "never", "Read the printer").failure,
											),
											settledAt: Option.some(failedAt),
										}),
								)
							}),
						),
					)

					const linked = yield* afterRestart(
						PrintStarts.use((starts) => starts.linkRun(start.id, firstSeenAt, linkedAt)),
					)
					const expected = new PrintStart({
						...start,
						state: "started",
						error: Option.none(),
						settledAt: Option.some(linkedAt),
						runFirstSeenAt: Option.some(firstSeenAt),
					})

					expect(linked).toStrictEqual(Option.some(expected))
					expect(yield* afterRestart(PrintStarts.use((starts) => starts.latest))).toStrictEqual(
						Option.some(expected),
					)
					expect(
						yield* afterRestart(
							PrintStarts.use((starts) => starts.linkRun(start.id, linkedAt, linkedAt)),
						),
					).toStrictEqual(Option.none())
					expect(
						yield* afterRestart(
							PrintStarts.use((starts) => starts.linkRun("start-0", firstSeenAt, linkedAt)),
						),
					).toStrictEqual(Option.none())
					// A linked start is no longer open, so a new start can begin.
					expect(
						yield* afterRestart(
							PrintStarts.use((starts) =>
								starts.begin(new PrintStart({ ...start, id: "start-2", sentAt: Option.none() })),
							),
						),
					).toBe(true)
					expect(
						yield* afterRestart(
							PrintStarts.use((starts) => starts.linkRun(start.id, firstSeenAt, linkedAt)),
						),
					).toStrictEqual(Option.none())
				}),
			)

			it.effect("reads a start stored before starts recorded Send and their run", () =>
				Effect.gen(function* () {
					yield* emptyDatabase
					const db = yield* makeWithDefaults()

					yield* db.execute(sql`
						insert into command (id, family, open, slot, record, requested_at)
						values ('start-old', 'print-start', false, null, ${JSON.stringify({
							id: "start-old",
							queueEntryId: start.queueEntryId,
							plateName: "coupon",
							state: "started",
							error: null,
							mismatches: [],
							requestedAt: requestedAt.toISOString(),
							settledAt: "2026-12-04T08:00:30.000Z",
						})}::jsonb, ${requestedAt.toISOString()}::timestamptz)
					`)

					const latest = yield* afterRestart(PrintStarts.use((starts) => starts.latest))

					expect(
						Option.map(latest, ({ sentAt, runFirstSeenAt, state }) => ({
							sentAt,
							runFirstSeenAt,
							state,
						})),
					).toStrictEqual(
						Option.some({ sentAt: Option.none(), runFirstSeenAt: Option.none(), state: "started" }),
					)
				}),
			)
		})
	},
)
