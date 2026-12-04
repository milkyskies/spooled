import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Option } from "effect"
import { TestClock } from "effect/testing"
import { applyTrayReport, type WrittenSlot } from "../../application/use-case/apply-tray-report"
import { listSlots } from "../../application/use-case/list-slots"
import { loadSpool } from "../../application/use-case/load-spool"
import { Filament, FilamentId, Material, StudioFilamentId } from "../../domain/models/filament"
import { PrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { ListedSpool, Spool, SpoolId, type SpoolStatus } from "../../domain/models/spool"
import { TrayProfile } from "../../domain/models/tray-profile"
import {
	CalendarDate,
	FilamentKey,
	Grams,
	PositiveGrams,
	ProductLine,
	Yen,
} from "../../domain/models/values"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import {
	type NewTrayProfile,
	type TrayProfileKey,
	TrayProfileRepository,
} from "../../domain/repositories/tray-profile-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import recorded from "./fixtures/x2d-trays.json"
import { decodeReport } from "./report"

const uuid = (n: number) => `01902d4e-7a1c-7c3f-bf2a-${String(n).padStart(12, "0")}`
const stamps = { createdAt: new Date(0), updatedAt: new Date(0) }

const filament = (n: number, material: string, colourHex: string) =>
	new Filament({
		id: FilamentId.make(uuid(n)),
		studioId: StudioFilamentId.make("P0000000"),
		key: FilamentKey.make(`filament-${n}`),
		productLine: ProductLine.make(`filament-${n}`),
		name: `Filament ${n}`,
		brand: "Elegoo",
		material: Material.make(material),
		colourHex: Option.some(colourHex),
		diameterMm: 1.75,
		nozzleSettings: [],
		speckleColourHex: Option.none(),
		notes: Option.none(),
		bedSettings: [],
		limits: Option.none(),
		tests: [],
		...stamps,
	})

const white = filament(1, "PETG", "#f2f2f0")
const black = filament(2, "PETG", "#101010")
const blackPla = filament(3, "PLA", "#000000")

const spool = (n: number, of: Filament, status: SpoolStatus = "open", boughtOn = "2026-11-01") =>
	new Spool({
		id: SpoolId.make(uuid(100 + n)),
		filamentId: of.id,
		shop: "Amazon",
		purchasedOn: CalendarDate.make(boughtOn),
		priceYen: Yen.make(2400),
		netGrams: PositiveGrams.make(1000),
		remainingGrams: Grams.make(status === "empty" ? 0 : 1000),
		status,
		notes: Option.none(),
		...stamps,
	})

const unused = () => Effect.die("not used")

const emptySlot = (slot: SlotName) =>
	new PrinterSlot({
		slot,
		spoolId: Option.none(),
		reportedMaterial: Option.none(),
		reportedColourHex: Option.none(),
		reportedPresetId: Option.none(),
		reportedAt: Option.none(),
		emptySince: Option.none(),
		assignment: "manual",
		candidateSpoolIds: [],
		...stamps,
	})

// An in-memory stand-in that keeps the rules the slot table enforces: one slot per spool, and a manual choice keeps the reported values.
const makeLive = (filaments: ReadonlyArray<Filament>, spools: ReadonlyArray<Spool>) => {
	const slots = new Map<SlotName, PrinterSlot>()
	const profiles = new Map<string, TrayProfile>()
	const profileKey = ({ presetId, material, colourHex }: TrayProfileKey) =>
		JSON.stringify([Option.getOrNull(presetId), material, colourHex])

	const store = (slot: PrinterSlot) => {
		const holder = Array.from(slots.values()).find(
			(other) =>
				other.slot !== slot.slot &&
				Option.isSome(slot.spoolId) &&
				Option.contains(other.spoolId, slot.spoolId.value),
		)

		// biome-ignore lint/plugin: a thrown error is how a test helper fails the test.
		if (holder) throw new Error(`${slot.slot} and ${holder.slot} hold one spool`)

		slots.set(slot.slot, slot)

		return slot
	}

	let nextId = 0

	return Layer.mergeAll(
		Layer.succeed(PrinterSlotRepository, {
			findAll: () =>
				Effect.sync(() =>
					Array.from(slots.values(), (slot) => ({ ...slot, filamentKey: Option.none() })),
				),
			unload: (spoolId) =>
				Effect.sync(() => {
					for (const slot of slots.values()) {
						if (!Option.contains(slot.spoolId, spoolId)) continue

						slots.set(
							slot.slot,
							new PrinterSlot({
								...slot,
								spoolId: Option.none(),
								emptySince: Option.none(),
								assignment: "manual",
							}),
						)
					}
				}),
			put: (name, spoolId) =>
				Effect.map(DateTime.nowAsDate, (updatedAt) =>
					store(
						new PrinterSlot({
							...(slots.get(name) ?? emptySlot(name)),
							spoolId,
							emptySince: Option.none(),
							assignment: "manual",
							candidateSpoolIds: [],
							updatedAt,
						}),
					),
				),
			save: (state) =>
				Effect.map(DateTime.nowAsDate, (updatedAt) => {
					store(new PrinterSlot({ ...state, createdAt: new Date(0), updatedAt }))
				}),
		}),
		Layer.succeed(TrayProfileRepository, {
			find: (key) => Effect.sync(() => Option.fromNullishOr(profiles.get(profileKey(key)))),
			save: (profile: NewTrayProfile) =>
				Effect.sync(() => {
					profiles.set(profileKey(profile), new TrayProfile({ ...profile, ...stamps }))
				}),
		}),
		Layer.succeed(FilamentRepository, {
			findAll: () => Effect.succeed(filaments),
			findByKey: unused,
			findByStudioId: unused,
			update: unused,
			insert: unused,
		}),
		Layer.succeed(SpoolRepository, {
			findById: () => Effect.die("not used"),
			findAll: () =>
				Effect.succeed(
					spools.map(
						(one) => new ListedSpool({ ...one, filamentKey: FilamentKey.make("any-filament") }),
					),
				),
			findForUpdate: (id) =>
				Effect.sync(() => Option.fromNullishOr(spools.find((one) => one.id === id))),
			insert: unused,
			update: unused,
			changeGrams: unused,
			findChanges: unused,
		}),
		Layer.succeed(IdGenerator, { nextId: () => Effect.sync(() => uuid(900 + ++nextId)) }),
		Layer.succeed(Transactor, { run: (effect) => effect }),
	)
}

const receive = (print: Record<string, unknown>, written: ReadonlyArray<WrittenSlot> = []) => {
	const event = Option.getOrThrow(
		decodeReport(JSON.stringify({ print: { command: "push_status", ...print } })),
	)

	return event._tag === "Reported" && event.ams ? applyTrayReport(event.ams, written) : Effect.void
}

type Tray = Record<string, unknown>

const petg = (id: number, colour: string): Tray => ({
	id: String(id),
	state: 11,
	tray_type: "PETG",
	tray_color: `${colour}FF`,
	tray_info_idx: "GFG99",
})

// A full report of the first AMS, whose presence bits mark the trays that describe a filament.
const full = (...trays: ReadonlyArray<Tray>) => ({
	msg: 0,
	ams: {
		ams: [{ id: "0", tray: trays }],
		ams_exist_bits: "1",
		tray_exist_bits: trays
			.reduce((mask, tray) => (tray.tray_type ? mask | (1 << Number(tray.id)) : mask), 0)
			.toString(16),
		power_on_flag: true,
	},
})

const partial = (ams: Record<string, unknown>) => ({ msg: 1, ams })

const empty = (id: number): Tray => ({ id: String(id), state: 10 })

const slotNamed = (name: string) =>
	Effect.gen(function* () {
		const slots = yield* listSlots()
		const found = slots.find((slot) => slot.slot === name)

		return {
			spool: Option.getOrNull(found?.spoolId ?? Option.none()),
			assignment: found?.assignment,
			candidates: found?.candidateSpoolIds,
		}
	})

// The printer keeps reporting the tray empty, once a second, for a little longer than a slot waits.
const emptyForLong = (report: Record<string, unknown>) =>
	Effect.gen(function* () {
		for (let second = 0; second <= 125; second++) {
			yield* receive(report)
			yield* TestClock.adjust("1 second")
		}
	})

const auto = (one: Spool) => ({ spool: one.id, assignment: "auto", candidates: [] })
const manual = (one: Spool | null) => ({
	spool: one?.id ?? null,
	assignment: "manual",
	candidates: [],
})
const askedWith = (...candidates: ReadonlyArray<Spool>) => ({
	spool: null,
	assignment: "asked",
	candidates: candidates.map((one) => one.id),
})

const load = (name: string, one: Spool | null) =>
	loadSpool({
		slot: SlotName.make(name),
		spoolId: Option.fromNullishOr(one?.id),
	})

describe("slots from the AMS report", () => {
	const whiteOpen = spool(1, white)
	const whiteSecond = spool(2, white, "open", "2026-11-02")
	const blackOpen = spool(3, black)

	it.effect("loads the one open spool of the filament nearest the reported colour", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))

			expect(yield* slotNamed("ams1-1")).toEqual(auto(whiteOpen))
		}).pipe(
			Effect.provide(
				makeLive([white, black, blackPla], [whiteOpen, blackOpen, spool(4, white, "sealed")]),
			),
		),
	)

	it.effect("asks between two open spools of one filament, listing both", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))

			expect(yield* slotNamed("ams1-1")).toEqual(askedWith(whiteOpen, whiteSecond))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, whiteSecond, blackOpen]))),
	)

	it.effect("offers a candidate only while no other slot holds it", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("external", whiteOpen)
			expect(yield* slotNamed("ams1-1")).toEqual(askedWith(whiteSecond))

			yield* load("external", null)
			expect(yield* slotNamed("ams1-1")).toEqual(askedWith(whiteOpen, whiteSecond))
		}).pipe(Effect.provide(makeLive([white], [whiteOpen, whiteSecond]))),
	)

	it.effect("takes the oldest sealed spool when none is open, passing over empty ones", () => {
		const finished = spool(5, white, "empty", "2026-10-01")
		const older = spool(6, white, "sealed", "2026-10-05")
		const newer = spool(7, white, "sealed", "2026-10-02")
		const oldest = spool(8, white, "sealed", "2026-10-03")

		return Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))

			expect(yield* slotNamed("ams1-1")).toEqual(auto(newer))
		}).pipe(Effect.provide(makeLive([white], [finished, older, newer, oldest])))
	})

	it.effect("does not take a spool that another slot holds", () => {
		const sealed = spool(5, white, "sealed")

		return Effect.gen(function* () {
			yield* load("external", whiteOpen)
			yield* receive(full(petg(0, "FFFFFF"), petg(1, "FFFFFF")))

			expect(yield* slotNamed("ams1-1")).toEqual(auto(sealed))
			expect(yield* slotNamed("ams1-2")).toEqual(askedWith())
		}).pipe(Effect.provide(makeLive([white], [whiteOpen, sealed])))
	})

	it.effect("asks with every spool of the material when no colour stands out", () => {
		const cream = filament(4, "PETG", "#f5efe0")
		const creamSpool = spool(5, cream)

		return Effect.gen(function* () {
			yield* receive(full(petg(0, "FAF8F0")))

			expect(yield* slotNamed("ams1-1")).toEqual(askedWith(whiteOpen, creamSpool))
		}).pipe(
			Effect.provide(
				makeLive([white, cream, blackPla], [whiteOpen, creamSpool, spool(6, blackPla)]),
			),
		)
	})

	it.effect("learns the answer, and asks nothing the next time the same tray values appear", () => {
		const next = spool(5, white, "sealed")

		// Pink is far from every filament, so only an answer can say what this tray means.
		return Effect.gen(function* () {
			yield* receive(full(petg(0, "FF66CC")))
			expect((yield* slotNamed("ams1-1")).assignment).toBe("asked")

			yield* load("ams1-1", whiteOpen)
			expect(yield* slotNamed("ams1-1")).toEqual(manual(whiteOpen))

			yield* emptyForLong(full(empty(0), empty(1)))
			yield* load("external", whiteOpen)
			yield* receive(full(empty(0), petg(1, "FF66CC")))

			expect(yield* slotNamed("ams1-2")).toEqual(auto(next))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, next])))
	})

	it.effect("replaces a learned answer with a later one", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FF66CC")))
			yield* load("ams1-1", whiteOpen)
			yield* load("ams1-1", blackOpen)
			yield* emptyForLong(full(empty(0)))
			yield* receive(full(petg(0, "FF66CC")))

			expect(yield* slotNamed("ams1-1")).toEqual(auto(blackOpen))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect("keeps a manual choice through repeated and partial reports of the same values", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-1", blackOpen)
			yield* receive(full(petg(0, "FFFFFF")))
			yield* receive(partial({ ams: [{ id: "0", tray: [{ id: "0", state: 11 }] }] }))
			yield* receive(partial({ ams: [{ id: "0", tray: [{ id: "0", tray_color: "FFFFFFFF" }] }] }))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(blackOpen))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect("keeps a spool loaded before the printer first described its tray", () =>
		Effect.gen(function* () {
			yield* load("ams1-1", blackOpen)
			// A partial report that arrives first cannot describe the tray, so it must not count as a change.
			yield* receive(partial({ ams: [{ id: "0", tray: [{ id: "0", tray_color: "FFFFFFFF" }] }] }))
			yield* receive(full(petg(0, "FFFFFF")))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(blackOpen))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect(
		"keeps the spool spooled set on the printer when the next report shows its filament",
		() =>
			Effect.gen(function* () {
				const written = [
					{ slot: SlotName.make("ams1-1"), spoolId: blackOpen.id, filamentId: "P80e8cc0" },
				]

				yield* receive(full(petg(0, "FFFFFF")))
				yield* load("ams1-1", blackOpen)
				yield* receive(full({ ...petg(0, "FFFFFF"), tray_info_idx: "P80e8cc0" }), written)

				expect(yield* slotNamed("ams1-1")).toEqual(manual(blackOpen))
			}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect("matches again when a written slot reports another filament than spooled set", () =>
		Effect.gen(function* () {
			const written = [
				{ slot: SlotName.make("ams1-1"), spoolId: blackOpen.id, filamentId: "P80e8cc0" },
			]

			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-1", blackOpen)
			yield* receive(full(petg(0, "000000")), written)

			expect(yield* slotNamed("ams1-1")).toEqual(auto(blackOpen))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect("matches again when a partial report changes the colour", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* receive(partial({ ams: [{ id: "0", tray: [{ id: "0", tray_color: "000000FF" }] }] }))

			expect(yield* slotNamed("ams1-1")).toEqual(auto(blackOpen))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect("moves two spools that swapped trays in one report", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF"), petg(1, "000000")))
			yield* receive(full(petg(0, "000000"), petg(1, "FFFFFF")))

			expect(yield* slotNamed("ams1-1")).toEqual(auto(blackOpen))
			expect(yield* slotNamed("ams1-2")).toEqual(auto(whiteOpen))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect("clears the slot of a tray that a full report shows empty", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF"), petg(1, "000000")))
			yield* load("ams1-1", whiteOpen)
			yield* emptyForLong(full(empty(0), petg(1, "000000")))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(null))
			expect(yield* slotNamed("ams1-2")).toEqual(auto(blackOpen))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect("asks about a spool nobody named on the printer, and clears it once taken out", () =>
		Effect.gen(function* () {
			const unnamedSpool = { ...full(empty(0)).ams, tray_exist_bits: "1" }

			yield* receive(full(empty(0)))
			yield* receive({ msg: 0, ams: unnamedSpool })
			expect(yield* slotNamed("ams1-1")).toEqual(askedWith())

			yield* load("ams1-1", whiteOpen)
			yield* receive({ msg: 0, ams: unnamedSpool })
			expect(yield* slotNamed("ams1-1")).toEqual(manual(whiteOpen))

			yield* emptyForLong(full(empty(0)))
			expect(yield* slotNamed("ams1-1")).toEqual(manual(null))
		}).pipe(Effect.provide(makeLive([white], [whiteOpen]))),
	)

	it.effect("clears a slot from the presence bits alone", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF"), petg(1, "000000")))
			yield* emptyForLong(partial({ tray_exist_bits: "2" }))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(null))
			expect(yield* slotNamed("ams1-2")).toEqual(auto(blackOpen))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect("keeps the slots of an AMS that is not connected", () =>
		Effect.gen(function* () {
			yield* load("ams2-1", blackOpen)
			yield* receive(full(petg(0, "FFFFFF")))

			expect(yield* slotNamed("ams2-1")).toEqual(manual(blackOpen))
		}).pipe(Effect.provide(makeLive([white, black], [whiteOpen, blackOpen]))),
	)

	it.effect("reads every tray of a recorded X2D report", () =>
		Effect.gen(function* () {
			yield* receive(recorded.print)
			const slots = yield* (yield* PrinterSlotRepository).findAll()

			expect(
				slots.map((slot) => [
					slot.slot,
					Option.getOrNull(slot.reportedMaterial),
					Option.getOrNull(slot.reportedColourHex),
					Option.getOrNull(slot.reportedPresetId),
				]),
			).toEqual([
				["ams1-1", null, null, null],
				["ams1-2", "PLA", "#000000", "GFA00"],
				["ams1-3", "PLA", "#0a2989", "GFA00"],
				["ams1-4", "PLA", "#c12e1f", "GFA00"],
				["amsht1-1", "PLA", "#ffffff", "GFA00"],
				["external", null, null, null],
				["external2", null, null, null],
			])
			expect(yield* slotNamed("ams1-2")).toEqual(auto(spool(5, blackPla)))
		}).pipe(Effect.provide(makeLive([white, blackPla], [whiteOpen, spool(5, blackPla)]))),
	)
})

describe("a slot that looks empty keeps its spool for a while", () => {
	const whiteOpen = spool(1, white)
	const blackOpen = spool(3, black)
	const live = makeLive([white, black], [whiteOpen, blackOpen])

	it.effect("keeps a manual choice through one empty report", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-1", blackOpen)
			yield* receive(full(empty(0)))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(blackOpen))

			yield* receive(full(petg(0, "FFFFFF")))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(blackOpen))
			expect((yield* listSlots()).find((slot) => slot.slot === "ams1-1")?.emptySince).toEqual(
				Option.none(),
			)
		}).pipe(Effect.provide(live)),
	)

	it.effect("keeps it through a minute of empty reports and releases it after two", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-1", blackOpen)

			for (let second = 0; second < 60; second++) {
				yield* receive(full(empty(0)))
				yield* TestClock.adjust("1 second")
			}

			expect(yield* slotNamed("ams1-1")).toEqual(manual(blackOpen))

			yield* emptyForLong(full(empty(0)))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(null))
		}).pipe(Effect.provide(live)),
	)

	it.effect("does not count a silence as time spent empty", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-1", blackOpen)
			yield* receive(full(empty(0)))
			yield* TestClock.adjust("10 minutes")
			yield* receive(full(empty(0)))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(blackOpen))

			yield* TestClock.adjust("1 second")
			yield* receive(full(empty(0)))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(blackOpen))
		}).pipe(Effect.provide(live)),
	)

	it.effect("matches at once when the tray reports other filament", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-1", blackOpen)
			yield* receive(full(empty(0)))
			yield* receive(full(petg(0, "FFFFFF"), petg(1, "000000")))
			yield* receive(full(empty(0), petg(1, "000000")))
			yield* receive(full(petg(0, "000000")))

			expect(yield* slotNamed("ams1-1")).toEqual(auto(blackOpen))
		}).pipe(Effect.provide(makeLive([black], [blackOpen]))),
	)

	it.effect("lets a spool the owner chooses during the wait stand", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-1", blackOpen)
			yield* receive(full(empty(0)))
			yield* load("ams1-1", whiteOpen)
			yield* receive(full(empty(0)))

			expect(yield* slotNamed("ams1-1")).toEqual(manual(whiteOpen))
		}).pipe(Effect.provide(live)),
	)

	it.effect("frees the old slot at once when the held spool is loaded elsewhere", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-1", blackOpen)
			yield* receive(full(empty(0)))
			yield* load("ams1-2", blackOpen)

			expect(yield* slotNamed("ams1-1")).toEqual(manual(null))
			expect(yield* slotNamed("ams1-2")).toEqual(manual(blackOpen))
		}).pipe(Effect.provide(live)),
	)

	it.effect("keeps all four choices through one report that says the whole AMS is empty", () =>
		Effect.gen(function* () {
			const spools = [1, 2, 3, 4].map((n) => spool(n, black))

			yield* receive(
				full(petg(0, "000000"), petg(1, "000000"), petg(2, "000000"), petg(3, "000000")),
			)

			for (const [index, one] of spools.entries()) yield* load(`ams1-${index + 1}`, one)

			yield* receive(full(empty(0), empty(1), empty(2), empty(3)))

			for (const [index, one] of spools.entries()) {
				expect(yield* slotNamed(`ams1-${index + 1}`)).toEqual(manual(one))
			}
		}).pipe(
			Effect.provide(
				makeLive(
					[black],
					[1, 2, 3, 4].map((n) => spool(n, black)),
				),
			),
		),
	)
})

describe("a held spool and the other spools of its filament", () => {
	const whiteOpen = spool(1, white)
	const whiteSealed = spool(2, white, "sealed")
	const whiteEmpty = spool(4, white, "empty")

	it.effect("moves a held spool to the slot it was put in, and frees the slot that held it", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))

			expect(yield* slotNamed("ams1-1")).toEqual(auto(whiteOpen))

			for (let second = 0; second < 10; second++) {
				yield* receive(full(empty(0)))
				yield* TestClock.adjust("1 second")
			}

			yield* receive(full(empty(0), petg(1, "FFFFFF")))

			expect(yield* slotNamed("ams1-2")).toEqual(auto(whiteOpen))
			expect(yield* slotNamed("ams1-1")).toEqual(manual(null))
		}).pipe(Effect.provide(makeLive([white], [whiteOpen, whiteSealed]))),
	)

	it.effect("takes a fresh spool when the held one is empty, so no grams are lost", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-1", whiteEmpty)
			yield* receive(full(empty(0)))
			yield* TestClock.adjust("5 seconds")
			yield* receive(full(petg(0, "FFFFFF")))

			expect(yield* slotNamed("ams1-1")).toEqual(auto(whiteSealed))
		}).pipe(Effect.provide(makeLive([white], [whiteEmpty, whiteSealed]))),
	)
})

// The X2D's full report once the owner took every spool out of the AMS. The X2D sends power_on_flag false while it runs, and a tray it has not read reports state 20.
const x2dAllOut = {
	msg: 0,
	ams: {
		ams: [{ id: "0", tray: [{ id: "0", state: 20 }, empty(1), empty(2), empty(3)] }],
		ams_exist_bits: "1",
		tray_exist_bits: "0",
		power_on_flag: false,
	},
}

describe("an AMS the owner emptied", () => {
	const whiteOpen = spool(1, white)
	const blackOpen = spool(3, black)
	const live = () => makeLive([white, black], [whiteOpen, blackOpen])
	const emptySinceOf = (name: string) =>
		listSlots().pipe(
			Effect.map((slots) => slots.find((slot) => slot.slot === name)?.emptySince ?? Option.none()),
		)

	it.effect("frees a manual choice once every tray has stayed out past the wait", () =>
		Effect.gen(function* () {
			yield* receive(full(petg(0, "FFFFFF"), petg(1, "000000")))
			yield* load("ams1-2", blackOpen)
			yield* receive(x2dAllOut)

			expect(Option.isSome(yield* emptySinceOf("ams1-2"))).toBe(true)

			yield* emptyForLong(x2dAllOut)

			expect(yield* slotNamed("ams1-2")).toEqual(manual(null))
			expect(yield* emptySinceOf("ams1-2")).toEqual(Option.none())
		}).pipe(Effect.provide(live())),
	)

	it.effect("frees a spool spooled set on the printer once every tray has stayed out", () =>
		Effect.gen(function* () {
			const written: WrittenSlot = {
				slot: SlotName.make("ams1-2"),
				spoolId: blackOpen.id,
				filamentId: "GFG99",
			}

			yield* receive(full(petg(0, "FFFFFF")))
			yield* load("ams1-2", blackOpen)
			yield* receive(full(petg(0, "FFFFFF"), petg(1, "000000")), [written])

			expect(yield* slotNamed("ams1-2")).toEqual(manual(blackOpen))

			yield* receive(x2dAllOut)

			expect(Option.isSome(yield* emptySinceOf("ams1-2"))).toBe(true)

			yield* emptyForLong(x2dAllOut)

			expect(yield* slotNamed("ams1-2")).toEqual(manual(null))
		}).pipe(Effect.provide(live())),
	)

	it.effect("frees an automatic match and a spool nobody named", () =>
		Effect.gen(function* () {
			const unnamedAndWhite = full({ id: "0", state: 20 }, petg(1, "FFFFFF"))

			yield* receive({ ...unnamedAndWhite, ams: { ...unnamedAndWhite.ams, tray_exist_bits: "3" } })

			expect(yield* slotNamed("ams1-1")).toEqual(askedWith())
			expect(yield* slotNamed("ams1-2")).toEqual(auto(whiteOpen))

			yield* emptyForLong(x2dAllOut)

			expect(yield* slotNamed("ams1-1")).toEqual(manual(null))
			expect(yield* slotNamed("ams1-2")).toEqual(manual(null))
			expect(
				(yield* listSlots())
					.filter((slot) => slot.slot === "ams1-1" || slot.slot === "ams1-2")
					.map((slot) => Option.getOrNull(slot.reportedMaterial)),
			).toEqual([null, null])
		}).pipe(Effect.provide(live())),
	)
})
