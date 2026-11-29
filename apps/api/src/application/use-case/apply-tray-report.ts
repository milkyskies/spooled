import { DateTime, Effect, Option } from "effect"
import type { TrayValues } from "../../domain/models/printer-slot"
import type { AmsReport } from "../../domain/models/tray-report"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { TrayProfileRepository } from "../../domain/repositories/tray-profile-repository"
import { compareTrays, TrayChange } from "../../domain/services/compare-trays"
import { matchSpool } from "../../domain/services/match-tray"
import { trayProfileKey } from "../../domain/services/tray-profile-key"

const reportedAs = ({ material, colourHex, presetId }: TrayValues, at: Date) => ({
	reportedMaterial: material,
	reportedColourHex: colourHex,
	reportedPresetId: presetId,
	reportedAt: Option.some(at),
})

const profileFilament = (values: TrayValues) =>
	Effect.gen(function* () {
		const profiles = yield* TrayProfileRepository
		const key = trayProfileKey(values)

		if (Option.isNone(key)) return Option.none()

		const profile = yield* profiles.find(key.value)

		return Option.map(profile, (found) => found.filamentId)
	})

const apply = (report: AmsReport) =>
	Effect.gen(function* () {
		const slots = yield* PrinterSlotRepository
		const stored = yield* slots.findAll()
		const changes = compareTrays(stored, report)

		if (changes.length === 0) return

		const now = yield* DateTime.nowAsDate

		// Every changed slot is released before any is matched, so a spool that moved between trays in one report is free again.
		for (const change of changes) {
			const kept = TrayChange.$is("FirstSeen")(change) ? Option.some(change.stored) : Option.none()

			yield* slots.save({
				slot: change.slot,
				...reportedAs(change.values, now),
				spoolId: Option.flatMap(kept, (slot) => slot.spoolId),
				assignment: Option.match(kept, {
					onNone: () => "manual" as const,
					onSome: (slot) => slot.assignment,
				}),
				candidateSpoolIds: [],
			})
		}

		const changed = changes.filter(TrayChange.$is("Changed"))

		if (changed.length === 0) return

		const filaments = yield* (yield* FilamentRepository).findAll()
		const spools = yield* (yield* SpoolRepository).findAll({})
		const released = new Set(
			changes.filter((change) => change._tag !== "FirstSeen").map((change) => change.slot),
		)
		const held = new Set(
			stored
				.filter((slot) => !released.has(slot.slot))
				.flatMap((slot) => Option.toArray(slot.spoolId)),
		)

		for (const { slot, values } of changed) {
			const choice = matchSpool(
				values,
				yield* profileFilament(values),
				filaments,
				spools.filter((spool) => !held.has(spool.id)),
			)

			if (Option.isSome(choice.spoolId)) {
				held.add(choice.spoolId.value)
			}

			yield* slots.save({ slot, ...reportedAs(values, now), ...choice })
			yield* Effect.logInfo("matched a tray").pipe(
				Effect.annotateLogs({
					slot,
					assignment: choice.assignment,
					spoolId: Option.getOrNull(choice.spoolId),
				}),
			)
		}
	})

// Brings the stored slots up to date with what the printer says its trays hold.
export const applyTrayReport = (report: AmsReport) =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		yield* transactor.run(apply(report))
	}).pipe(Effect.withSpan("applyTrayReport"))
