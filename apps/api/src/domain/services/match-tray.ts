import { Array as Arr, Option, Order, Schema } from "effect"
import { type Filament, type FilamentId, Material } from "../models/filament"
import type { SlotAssignment, TrayValues } from "../models/printer-slot"
import type { Spool, SpoolId } from "../models/spool"
import { deltaE76 } from "./colour-distance"

// A nearest colour counts only when it is under this difference, and this much nearer than the runner-up.
const nearEnough = 20
const clearLead = 10

// Bambu's own support filaments for PLA can report their material as plain PLA, so their preset ids decide.
const plaSupportPresets: ReadonlySet<string> = new Set(["GFS00", "GFS02", "GFS05"])

const plaSupport = Material.make("PLA_SUPPORT")
const tpu = Material.make("TPU")
const other = Material.make("OTHER")
const decodeMaterial = Schema.decodeUnknownOption(Material)

export const materialOfTray = (trayType: string, presetId: Option.Option<string>): Material => {
	if (Option.exists(presetId, (id) => plaSupportPresets.has(id))) return plaSupport

	const normalised = trayType.trim().toUpperCase()

	if (normalised === "TPU-AMS") return tpu

	// The printer marks a support filament with a trailing -S, as in PLA-S.
	return Option.getOrElse(decodeMaterial(normalised.replace(/-S$/u, "_SUPPORT")), () => other)
}

// A filament recorded as OTHER stands in for any material that no filament is recorded as.
export const filamentsOfTray = (
	{ material, presetId }: TrayValues,
	filaments: ReadonlyArray<Filament>,
): ReadonlyArray<Filament> =>
	Option.match(
		Option.filter(material, (name) => name.length > 0),
		{
			onNone: () => [],
			onSome: (trayType) => {
				const wanted = materialOfTray(trayType, presetId)
				const exact = filaments.filter((filament) => filament.material === wanted)

				if (exact.length > 0) return exact

				return filaments.filter((filament) => filament.material === other)
			},
		},
	)

export const nearestFilament = (
	colourHex: Option.Option<string>,
	candidates: ReadonlyArray<Filament>,
): Option.Option<FilamentId> => {
	if (Option.isNone(colourHex)) return Option.none()

	const ranked = candidates
		.flatMap((filament) =>
			Option.match(filament.colourHex, {
				onNone: () => [],
				onSome: (hex) => [{ id: filament.id, distance: deltaE76(colourHex.value, hex) }],
			}),
		)
		.sort((one, other) => one.distance - other.distance)
	const [nearest, next] = ranked

	if (nearest === undefined || nearest.distance >= nearEnough) return Option.none()

	if (next !== undefined && next.distance - nearest.distance < clearLead) return Option.none()

	return Option.some(nearest.id)
}

// A tray set to a filament that spooled made for Bambu Studio reports that filament's identifier.
export const filamentOfStudioId = (
	presetId: Option.Option<string>,
	filaments: ReadonlyArray<Filament>,
): Option.Option<FilamentId> =>
	Option.flatMap(presetId, (id) =>
		Option.fromNullishOr(filaments.find((filament) => filament.studioId === id)),
	).pipe(Option.map((filament) => filament.id))

export type SpoolChoice = {
	readonly spoolId: Option.Option<SpoolId>
	readonly assignment: Exclude<SlotAssignment, "manual">
	readonly candidateSpoolIds: ReadonlyArray<SpoolId>
}

const chosen = (spool: Spool): SpoolChoice => ({
	spoolId: Option.some(spool.id),
	assignment: "auto",
	candidateSpoolIds: [],
})

const asked = (candidates: ReadonlyArray<Spool>): SpoolChoice => ({
	spoolId: Option.none(),
	assignment: "asked",
	candidateSpoolIds: candidates.map((spool) => spool.id),
})

// Open spools first, then the oldest purchase. Ids are uuid v7, so they break a tie in the order the spools were recorded.
const useFirst = Order.combineAll<Spool>([
	Order.mapInput(Order.Number, (spool) => (spool.status === "open" ? 0 : 1)),
	Order.mapInput(Order.String, (spool) => spool.purchasedOn),
	Order.mapInput(Order.String, (spool) => spool.id),
])

// Picks the spool for a tray that reports new values. The free spools are the ones no other slot holds. A reported Studio identifier names the filament first, then a profile, the filament someone gave these values before, then the colour.
export const matchSpool = (
	values: TrayValues,
	profileFilamentId: Option.Option<FilamentId>,
	filaments: ReadonlyArray<Filament>,
	freeSpools: ReadonlyArray<Spool>,
): SpoolChoice => {
	const ofMaterial = filamentsOfTray(values, filaments)
	const filamentId = filamentOfStudioId(values.presetId, filaments).pipe(
		Option.orElse(() => profileFilamentId),
		Option.orElse(() => nearestFilament(values.colourHex, ofMaterial)),
	)
	const usable = Arr.sort(
		freeSpools.filter((spool) => spool.status !== "empty"),
		useFirst,
	)

	if (Option.isNone(filamentId)) {
		const possible = new Set(ofMaterial.map((filament) => filament.id))

		return asked(usable.filter((spool) => possible.has(spool.filamentId)))
	}

	const [first, second] = usable.filter((spool) => spool.filamentId === filamentId.value)

	if (first === undefined) return asked([])

	// A second open spool means either could be the one in the tray.
	if (first.status === "open" && second?.status === "open") {
		return asked(
			usable.filter((spool) => spool.filamentId === filamentId.value && spool.status === "open"),
		)
	}

	return chosen(first)
}
