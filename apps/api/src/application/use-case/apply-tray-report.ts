import { DateTime, Effect, Option } from "effect"
import type { PrinterSlot, SlotName, TrayValues } from "../../domain/models/printer-slot"
import type { SpoolId } from "../../domain/models/spool"
import type { AmsReport } from "../../domain/models/tray-report"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import {
	PrinterSlotRepository,
	type SlotState,
} from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { TrayProfileRepository } from "../../domain/repositories/tray-profile-repository"
import { compareTrays, reportedValues, TrayChange } from "../../domain/services/compare-trays"
import { matchSpool } from "../../domain/services/match-tray"
import { HoldStep, holdStep } from "../../domain/services/slot-hold"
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

type Settled = SlotState | undefined

// What one change leaves in the slot. A slot that holds a spool and looks empty keeps it until the wait is over.
const settle = (change: TrayChange, stored: PrinterSlot | undefined, now: Date): Settled => {
	const freed = (values: TrayValues): SlotState => ({
		slot: change.slot,
		...reportedAs(values, now),
		spoolId: Option.none(),
		emptySince: Option.none(),
		assignment: "manual",
		candidateSpoolIds: [],
	})
	const kept = (
		slot: PrinterSlot,
		values: TrayValues,
		emptySince: Option.Option<Date>,
	): SlotState => ({
		slot: slot.slot,
		...reportedAs(values, now),
		spoolId: slot.spoolId,
		emptySince,
		assignment: slot.assignment,
		candidateSpoolIds: [],
	})

	return TrayChange.$match(change, {
		Changed: ({ values }) => freed(values),
		FirstSeen: ({ values, stored: slot }) => kept(slot, values, Option.none()),
		Resumed: ({ values, stored: slot }) => kept(slot, values, Option.none()),
		Emptied: ({ values }) => {
			if (stored === undefined || Option.isNone(stored.spoolId)) return freed(values)

			// The values the printer last reported stay, so the same filament coming back is the same spool.
			const holding = (emptySince: Option.Option<Date>): SlotState => ({
				slot: stored.slot,
				spoolId: stored.spoolId,
				reportedMaterial: stored.reportedMaterial,
				reportedColourHex: stored.reportedColourHex,
				reportedPresetId: stored.reportedPresetId,
				reportedAt: stored.reportedAt,
				emptySince,
				assignment: stored.assignment,
				candidateSpoolIds: stored.candidateSpoolIds,
			})

			return HoldStep.$match(holdStep(stored, now), {
				Begin: () => holding(Option.some(now)),
				Touch: () => holding(stored.emptySince),
				Keep: () => undefined,
				Release: () => freed(values),
			})
		},
	})
}

// A slot spooled is setting, or has set, on the printer for a spool the owner picked.
export type WrittenSlot = {
	readonly slot: SlotName
	readonly spoolId: SpoolId
	readonly filamentId: string
}

// The report that follows a write shows the values spooled sent, and the owner's choice stays rather than starting a new match.
const writtenFor = (written: ReadonlyArray<WrittenSlot>, change: TrayChange) =>
	TrayChange.$is("Changed")(change)
		? Option.fromNullishOr(
				written.find(
					(each) =>
						each.slot === change.slot &&
						Option.exists(
							change.values.presetId,
							(id) => id.toLowerCase() === each.filamentId.toLowerCase(),
						),
				),
			)
		: Option.none<WrittenSlot>()

const apply = (report: AmsReport, writes: ReadonlyArray<WrittenSlot>) =>
	Effect.gen(function* () {
		const slots = yield* PrinterSlotRepository
		const stored = yield* slots.findAll()
		const reported = compareTrays(stored, report)

		if (reported.length === 0) return false

		const now = yield* DateTime.nowAsDate
		const filaments = yield* (yield* FilamentRepository).findAll()
		const spools = yield* (yield* SpoolRepository).findAll({})
		const emptySpools = new Set(
			spools.filter((spool) => spool.status === "empty").map((spool) => spool.id),
		)
		// A spool with no grams left cannot be the one that came back, so a tray that resumes with one held is a new spool and needs a match. Otherwise the fresh spool's grams would be charged to the empty one and lost.
		const changes = reported.map((change) =>
			TrayChange.$is("Resumed")(change) &&
			Option.exists(change.stored.spoolId, (id) => emptySpools.has(id))
				? TrayChange.Changed({ slot: change.slot, values: change.values })
				: change,
		)
		const storedBySlot = new Map(stored.map((slot) => [slot.slot, slot]))
		// What each slot holds once every change is settled, so a spool that moved between trays in one report is free again.
		const holds = new Map(
			stored.map((slot) => [slot.slot, { spoolId: slot.spoolId, emptySince: slot.emptySince }]),
		)
		let written = false

		for (const change of changes) {
			const settled = settle(change, storedBySlot.get(change.slot), now)

			if (settled === undefined) continue

			holds.set(change.slot, { spoolId: settled.spoolId, emptySince: settled.emptySince })
			written = true
			yield* slots.save(settled)
		}

		const changed = changes.filter(TrayChange.$is("Changed"))

		if (changed.length === 0) return written

		// A spool held by a slot that looks empty stays a candidate, because the owner may have moved it to another slot while the first one reads empty.
		const waiting = new Map<SpoolId, SlotName>()

		for (const [slot, hold] of holds) {
			if (Option.isSome(hold.spoolId) && Option.isSome(hold.emptySince)) {
				waiting.set(hold.spoolId.value, slot)
			}
		}

		const held = new Set(
			[
				...[...holds.values()].flatMap((hold) => Option.toArray(hold.spoolId)),
				...changed.flatMap((change) =>
					Option.toArray(Option.map(writtenFor(writes, change), ({ spoolId }) => spoolId)),
				),
			].filter((id) => !waiting.has(id)),
		)

		for (const change of changed) {
			const { slot, values } = change
			const kept = writtenFor(writes, change)

			if (Option.isSome(kept)) {
				yield* slots.save({
					slot,
					...reportedAs(values, now),
					spoolId: Option.some(kept.value.spoolId),
					emptySince: Option.none(),
					assignment: "manual",
					candidateSpoolIds: [],
				})
				continue
			}

			const choice = matchSpool(
				values,
				yield* profileFilament(values),
				filaments,
				spools.filter((spool) => !held.has(spool.id)),
			)

			if (Option.isSome(choice.spoolId)) {
				held.add(choice.spoolId.value)

				const leaving = waiting.get(choice.spoolId.value)
				const leavingStored = leaving === undefined ? undefined : storedBySlot.get(leaving)

				// The slot gives the spool up before the new slot takes it, because a spool sits in one slot at most.
				if (leaving !== undefined && leaving !== slot && leavingStored !== undefined) {
					const emptied = changes.find(
						(change) => TrayChange.$is("Emptied")(change) && change.slot === leaving,
					)

					yield* slots.save({
						slot: leaving,
						...reportedAs(emptied?.values ?? reportedValues(leavingStored), now),
						spoolId: Option.none(),
						emptySince: Option.none(),
						assignment: "manual",
						candidateSpoolIds: [],
					})
					waiting.delete(choice.spoolId.value)
				}
			}

			yield* slots.save({ slot, ...reportedAs(values, now), emptySince: Option.none(), ...choice })
			yield* Effect.logInfo("matched a tray").pipe(
				Effect.annotateLogs({
					slot,
					assignment: choice.assignment,
					spoolId: Option.getOrNull(choice.spoolId),
				}),
			)
		}

		return true
	})

// Brings the stored slots up to date with what the printer says its trays hold. The answer is true when a slot was written.
export const applyTrayReport = (report: AmsReport, written: ReadonlyArray<WrittenSlot> = []) =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(apply(report, written))
	}).pipe(Effect.withSpan("applyTrayReport"))
