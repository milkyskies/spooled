import { Array as Arr, Effect, Option } from "effect"
import type { Bed } from "../../domain/models/bed"
import type { Nozzle } from "../../domain/models/nozzle"
import {
	UpkeepOverview,
	type UpkeepOwner,
	type UpkeepOwnerKind,
	type UpkeepTask,
	UpkeepTaskStatus,
} from "../../domain/models/upkeep"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { UpkeepRepository } from "../../domain/repositories/upkeep-repository"
import { lastDone, minutesSinceDone, ownerMinutes, upkeepState } from "../../domain/services/upkeep"

export const printerName = "Printer"

export const ownerKindOf = (owner: UpkeepOwner): UpkeepOwnerKind => {
	switch (owner._tag) {
		case "Printer":
			return "printer"
		case "Nozzle":
			return "nozzle"
		case "Bed":
			return "bed"
		default: {
			const exhaustive: never = owner

			return exhaustive
		}
	}
}

export const ownerNameOf = (
	owner: UpkeepOwner,
	nozzles: ReadonlyArray<Pick<Nozzle, "id" | "name">>,
	beds: ReadonlyArray<Pick<Bed, "id" | "name">>,
) => {
	switch (owner._tag) {
		case "Printer":
			return printerName
		case "Nozzle":
			return nozzles.find((nozzle) => nozzle.id === owner.nozzleId)?.name ?? "Unknown nozzle"
		case "Bed":
			return beds.find((bed) => bed.id === owner.bedId)?.name ?? "Unknown build plate"
		default: {
			const exhaustive: never = owner

			return exhaustive
		}
	}
}

export const readUpkeep = Effect.gen(function* () {
	const upkeep = yield* UpkeepRepository
	const printJobs = yield* PrintJobRepository
	const nozzles = yield* NozzleRepository
	const beds = yield* BedRepository
	const settings = yield* SettingRepository

	const tasks = yield* upkeep.findTasks()
	const log = yield* upkeep.findLog()
	const jobs = yield* printJobs.findAll({})
	const allNozzles = yield* nozzles.findAll()
	const allBeds = yield* beds.findAll()
	const baseline = (yield* settings.findStored()).printerBaselineMinutes ?? 0

	return { tasks, log, jobs, nozzles: allNozzles, beds: allBeds, baseline }
})

export const statusOf = (
	task: UpkeepTask,
	read: Effect.Success<typeof readUpkeep>,
): UpkeepTaskStatus => {
	const owned = ownerMinutes(task.owner, read.jobs, read.baseline)
	const done = lastDone(task, read.log)
	const since = minutesSinceDone(owned.minutes, done)

	return new UpkeepTaskStatus({
		id: task.id,
		name: task.name,
		note: task.note,
		ownerKind: ownerKindOf(task.owner),
		ownerName: ownerNameOf(task.owner, read.nozzles, read.beds),
		intervalHours: task.intervalHours,
		intervalSource: task.intervalSource,
		state: upkeepState(task, since),
		minutesSinceDone: since,
		lastDoneAt: Option.map(done, (entry) => entry.doneAt),
		runsWithoutMinutes: owned.runsWithoutMinutes,
	})
}

export const getUpkeep = readUpkeep.pipe(
	Effect.map(
		(read) =>
			new UpkeepOverview({
				printerBaselineMinutes: read.baseline,
				printerMinutes: ownerMinutes({ _tag: "Printer" }, read.jobs, read.baseline).minutes,
				tasks: read.tasks.map((task) => statusOf(task, read)),
				log: Arr.take(read.log, 50),
			}),
	),
	Effect.withSpan("getUpkeep"),
)
