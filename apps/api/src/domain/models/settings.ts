import { Schema } from "effect"

// Two decimals keep the cost arithmetic exact, and the upper bounds are far above any home printer or tariff.
const settingNumber = (maximum: number) =>
	Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum }), Schema.isMultipleOf(0.01))

export const PrinterWatts = settingNumber(10_000).pipe(Schema.brand("PrinterWatts"))
export type PrinterWatts = typeof PrinterWatts.Type

export const ElectricityYenPerKwh = settingNumber(1_000).pipe(Schema.brand("ElectricityYenPerKwh"))
export type ElectricityYenPerKwh = typeof ElectricityYenPerKwh.Type

export class Settings extends Schema.Class<Settings>("Settings")({
	printerWatts: PrinterWatts,
	electricityYenPerKwh: ElectricityYenPerKwh,
}) {}

// The settings that have a stored row. A key with no row keeps its default.
export const StoredSettings = Schema.Struct({
	printerWatts: Schema.optionalKey(PrinterWatts),
	electricityYenPerKwh: Schema.optionalKey(ElectricityYenPerKwh),
	// Minutes the printer ran before spooled counted. It is stored with the settings but is not a cost setting.
	printerBaselineMinutes: Schema.optionalKey(
		Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100_000_000 })),
	),
})
export type StoredSettings = typeof StoredSettings.Type

export const defaultSettings = new Settings({
	printerWatts: PrinterWatts.make(150),
	electricityYenPerKwh: ElectricityYenPerKwh.make(31),
})
