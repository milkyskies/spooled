import { Effect, Layer, Option } from "effect"
import { Bed, BedId, type BedType } from "../../domain/models/bed"
import type { StoredBedPosition, StoredNozzlePosition } from "../../domain/models/fitted"
import { Nozzle, type NozzleDiameterMm, NozzleId } from "../../domain/models/nozzle"
import { BedKey, NozzleKey } from "../../domain/models/values"
import { BedRepository } from "../../domain/repositories/bed-repository"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { NozzleRepository } from "../../domain/repositories/nozzle-repository"

const uuid = (suffix: number) => `01902d4e-7a1c-7c3f-bf2a-${suffix.toString().padStart(12, "0")}`

export const nozzle = (
	suffix: number,
	key: string,
	fields: Partial<Nozzle> & { readonly diameterMm?: NozzleDiameterMm } = {},
) =>
	new Nozzle({
		id: NozzleId.make(uuid(suffix)),
		key: NozzleKey.make(key),
		name: key,
		diameterMm: 0.4,
		flow: "standard",
		material: "Hardened steel",
		fits: "either",
		serial: Option.none(),
		workshopItemId: Option.none(),
		notes: Option.none(),
		retiredAt: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})

export const bed = (
	suffix: number,
	key: string,
	fields: Partial<Bed> & { readonly bedType?: BedType } = {},
) =>
	new Bed({
		id: BedId.make(uuid(suffix)),
		key: BedKey.make(key),
		name: key,
		bedType: "Textured PEI Plate",
		reportedId: Option.none(),
		workshopItemId: Option.none(),
		notes: Option.none(),
		retiredAt: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})

export const makeFittedStore = (
	nozzles: ReadonlyArray<Nozzle> = [],
	beds: ReadonlyArray<Bed> = [],
) => {
	const nozzlePositions: Array<StoredNozzlePosition> = []
	const bedPositions: Array<StoredBedPosition> = []

	return { nozzles: [...nozzles], beds: [...beds], nozzlePositions, bedPositions }
}

export type FittedStore = ReturnType<typeof makeFittedStore>

const unused = () => Effect.die("not used")

const replaceWhere = <A>(rows: Array<A>, matches: (row: A) => boolean, next: (row: A) => A) => {
	const index = rows.findIndex(matches)
	const current = rows[index]

	if (current === undefined) return Option.none<A>()

	const changed = next(current)
	rows[index] = changed

	return Option.some(changed)
}

export const makeFittedLive = (store: FittedStore) =>
	Layer.mergeAll(
		Layer.succeed(NozzleRepository, {
			findAll: () => Effect.sync(() => [...store.nozzles]),
			findByKey: (key) =>
				Effect.sync(() => Option.fromNullishOr(store.nozzles.find((known) => known.key === key))),
			insert: unused,
			update: (key, patch) =>
				Effect.sync(() =>
					replaceWhere(
						store.nozzles,
						(known) => known.key === key,
						(known) => new Nozzle({ ...known, ...patch }),
					),
				),
		}),
		Layer.succeed(BedRepository, {
			findAll: () => Effect.sync(() => [...store.beds]),
			findByKey: (key) =>
				Effect.sync(() => Option.fromNullishOr(store.beds.find((known) => known.key === key))),
			insert: unused,
			update: (key, patch) =>
				Effect.sync(() =>
					replaceWhere(
						store.beds,
						(known) => known.key === key,
						(known) => new Bed({ ...known, ...patch }),
					),
				),
		}),
		Layer.succeed(FittedRepository, {
			lock: () => Effect.void,
			findNozzles: () => Effect.sync(() => [...store.nozzlePositions]),
			findBed: () => Effect.sync(() => [...store.bedPositions]),
			saveNozzles: (positions) =>
				Effect.sync(() => {
					store.nozzlePositions.splice(0, store.nozzlePositions.length, ...positions)
				}),
			saveBed: (position) =>
				Effect.sync(() => {
					store.bedPositions.splice(0, store.bedPositions.length, position)
				}),
		}),
	)
