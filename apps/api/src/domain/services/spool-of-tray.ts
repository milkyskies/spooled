import { Option, Result } from "effect"
import { SlotName } from "../models/printer-slot"
import type { SlotLoad } from "../models/slot-load"
import type { SpoolId } from "../models/spool"
import type { FilamentKey } from "../models/values"

const unusedTray = 0xffff

// A tray code is the AMS unit number times 256 plus the tray number. Regular units are 0 to 3, AMS HT units start at 128, 255 is the external holder and 254 the second one.
export const slotOfTray = (code: number): Result.Result<SlotName, string> => {
	const unit = code >> 8
	const tray = code & 0xff

	if (unit <= 3 && tray <= 3) return Result.succeed(SlotName.make(`ams${unit + 1}-${tray + 1}`))

	if (unit >= 128 && unit < 136 && tray === 0) {
		return Result.succeed(SlotName.make(`amsht${unit - 127}-1`))
	}

	if (unit === 255 && tray === 0) return Result.succeed(SlotName.make("external"))

	if (unit === 254 && tray === 0) return Result.succeed(SlotName.make("external2"))

	return Result.fail(`an unrecognised tray (code ${code})`)
}

// The code a mapping gives a filament, unless it gives it no tray.
export const isUsedTray = (code: number) => code !== unusedTray

export type LoadedSpool = {
	readonly slot: SlotName
	readonly spoolId: SpoolId
	readonly filamentKey: Option.Option<FilamentKey>
}

// The spool loaded in a tray. A failure says where the tray's filament came from, as a clause that follows the filament's name.
export const spoolOfTray = (
	slots: ReadonlyArray<SlotLoad>,
	code: number,
): Result.Result<LoadedSpool, string> =>
	slotOfTray(code).pipe(
		Result.mapError((place) => `came from ${place}`),
		Result.flatMap((slot) => {
			const stored = slots.find((candidate) => candidate.slot === slot)
			const missing =
				stored?.assignment === "asked"
					? "is waiting for someone to say which spool it holds"
					: "has no spool loaded"

			return Option.fromNullishOr(stored).pipe(
				Option.flatMap(({ spoolId, filamentKey }) =>
					Option.map(spoolId, (id) => ({ slot, spoolId: id, filamentKey })),
				),
				Result.fromOption(() => `came from ${slot}, which ${missing}`),
			)
		}),
	)
