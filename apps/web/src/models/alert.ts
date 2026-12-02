import { Data } from "effect"
import type {
	AlertEntryEncoded,
	AlertEntryEncodedStatus,
	AlertOverviewEncoded,
	AlertPhoneEncoded,
	AlertSettingsEncoded,
} from "@/services/api/_generated/spooled"

export type AlertStatus = AlertEntryEncodedStatus

export type AlertEvent =
	| "printFinished"
	| "printFailed"
	| "printerProblem"
	| "printerLost"
	| "upkeepDue"
	| "filamentShort"
	| "printCountdown"
	| "slotMismatch"
	| "amsHumidity"

// Both times are HH:mm in Japan time.
export interface QuietHours {
	readonly start: string
	readonly end: string
}

export class AlertEntry extends Data.Class<{
	readonly id: string
	readonly createdAt: Date
	readonly title: string
	readonly body: string
	readonly path: string
	readonly status: AlertStatus
	readonly note: string
}> {
	static fromApi(dto: AlertEntryEncoded): AlertEntry {
		return new AlertEntry({ ...dto, createdAt: new Date(dto.createdAt) })
	}
}

export class AlertPhone extends Data.Class<{
	readonly id: string
	readonly label: string
	readonly createdAt: Date
}> {
	static fromApi(dto: AlertPhoneEncoded): AlertPhone {
		return new AlertPhone({ ...dto, createdAt: new Date(dto.createdAt) })
	}
}

export class AlertSettings extends Data.Class<
	Record<AlertEvent, boolean> & {
		readonly quietHours: QuietHours | undefined
		// Undefined means no limit, so the humidity alert never fires.
		readonly humidityLimitPercent: number | undefined
	}
> {
	static fromApi(dto: AlertSettingsEncoded): AlertSettings {
		return new AlertSettings({
			...dto,
			// A server that stored its settings before this alert existed sends none, which means off.
			filamentShort: dto.filamentShort ?? false,
			printCountdown: dto.printCountdown ?? false,
			slotMismatch: dto.slotMismatch ?? false,
			amsHumidity: dto.amsHumidity ?? false,
			humidityLimitPercent: dto.humidityLimitPercent ?? undefined,
			quietHours: dto.quietHours ?? undefined,
		})
	}
}

export class AlertOverview extends Data.Class<{
	// Absent when the server has no push keys.
	readonly publicKey: string | undefined
	readonly settings: AlertSettings
	readonly phones: ReadonlyArray<AlertPhone>
	readonly alerts: ReadonlyArray<AlertEntry>
}> {
	static fromApi(dto: AlertOverviewEncoded): AlertOverview {
		return new AlertOverview({
			publicKey: dto.publicKey ?? undefined,
			settings: AlertSettings.fromApi(dto.settings),
			phones: dto.phones.map(AlertPhone.fromApi),
			alerts: dto.alerts.map(AlertEntry.fromApi),
		})
	}
}
