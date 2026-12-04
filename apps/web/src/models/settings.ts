import { Data } from "effect"
import type { SettingsEncoded } from "@/services/api/_generated/spooled"

// The owner's hours are HH:mm in Japan time.
export class Settings extends Data.Class<{
	readonly printerWatts: number
	readonly electricityYenPerKwh: number
	readonly hoursStart: string
	readonly hoursEnd: string
	readonly plateGapMinutes: number
}> {
	static fromApi(dto: SettingsEncoded): Settings {
		return new Settings({
			printerWatts: dto.printerWatts,
			electricityYenPerKwh: dto.electricityYenPerKwh,
			hoursStart: dto.hoursStart,
			hoursEnd: dto.hoursEnd,
			plateGapMinutes: dto.plateGapMinutes,
		})
	}
}
