import { Data } from "effect"
import type { ColourNamesEncoded } from "@/services/api/_generated/spooled"

export class ColourNames extends Data.Class<{
	readonly filaments: ReadonlyMap<string, string>
	readonly slots: ReadonlyMap<string, string>
}> {
	static fromApi(dto: ColourNamesEncoded): ColourNames {
		return new ColourNames({
			filaments: new Map(dto.filaments.map((entry) => [entry.filamentKey, entry.name])),
			slots: new Map(dto.slots.map((entry) => [entry.slot, entry.name])),
		})
	}
}
