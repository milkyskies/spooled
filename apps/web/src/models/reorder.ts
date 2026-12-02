import { Data } from "effect"
import type {
	ReorderForecastEncoded,
	ReorderRowEncoded,
	ReorderRowEncodedState,
} from "@/services/api/_generated/spooled"

export type ReorderState = ReorderRowEncodedState

export class ReorderRow extends Data.Class<{
	readonly filamentKey: string
	readonly filamentName: string
	readonly stockGrams: number
	readonly gramsPerDay: number | undefined
	readonly daysLeft: number | undefined
	readonly reorderBy: string | undefined
	readonly queueNeedGrams: number
	readonly queueShortGrams: number
	readonly state: ReorderState
}> {
	static fromApi(dto: ReorderRowEncoded): ReorderRow {
		return new ReorderRow({
			filamentKey: dto.filamentKey,
			filamentName: dto.filamentName,
			stockGrams: dto.stockGrams,
			gramsPerDay: dto.gramsPerDay ?? undefined,
			daysLeft: dto.daysLeft ?? undefined,
			reorderBy: dto.reorderBy ?? undefined,
			queueNeedGrams: dto.queueNeedGrams,
			queueShortGrams: dto.queueShortGrams,
			state: dto.state,
		})
	}
}

export class ReorderSettings extends Data.Class<{
	readonly deliveryDays: number
	readonly marginDays: number
}> {}

export class WatchedAway extends Data.Class<{
	readonly filamentKey: string
	readonly filamentName: string
}> {}

export class ReorderForecast extends Data.Class<{
	readonly settings: ReorderSettings
	readonly rows: ReadonlyArray<ReorderRow>
	readonly unwatched: ReadonlyArray<WatchedAway>
}> {
	static fromApi(dto: ReorderForecastEncoded): ReorderForecast {
		return new ReorderForecast({
			settings: new ReorderSettings({
				deliveryDays: dto.settings.deliveryDays,
				marginDays: dto.settings.marginDays,
			}),
			rows: dto.rows.map(ReorderRow.fromApi),
			unwatched: dto.unwatched.map((entry) => new WatchedAway(entry)),
		})
	}
}
