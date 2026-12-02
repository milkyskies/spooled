import { formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { AmsUnit, PrinterStatus } from "@/models/printer-status"

// The names the owner reads on the AMS, where the slots say ams1 and amsht1.
export const unitName = (unit: string) =>
	unit.startsWith("amsht") ? `AMS HT ${unit.slice(5)}` : `AMS ${unit.slice(3)}`

export const dryingText = (unit: AmsUnit): string | undefined => {
	switch (unit.dryPhase) {
		case undefined:
		case "off":
			return undefined
		case "checking":
			return "Checking before drying"
		case "drying":
			return unit.dryMinutesLeft === undefined || unit.dryMinutesLeft === 0
				? "Drying"
				: `Drying, ${formatMinutes(unit.dryMinutesLeft)} left`
		case "cooling":
			return "Cooling after drying"
		case "stopping":
			return "Stopping the drying"
		case "error":
			return "Drying error"
		case "heaterOutOfControl":
			return "Heater out of control"
		default: {
			const exhaustive: never = unit.dryPhase

			return exhaustive
		}
	}
}

const isFault = (unit: AmsUnit) =>
	unit.dryPhase === "error" || unit.dryPhase === "heaterOutOfControl"

interface AmsHumidityProps {
	status: PrinterStatus
}

export function AmsHumidity(props: AmsHumidityProps) {
	const { amsUnits, connected } = props.status

	if (amsUnits.length === 0) return null

	return (
		<ul className={cn("flex flex-col gap-1", !connected && "opacity-60")}>
			{amsUnits.map((unit) => {
				const drying = dryingText(unit)

				return (
					<li
						key={unit.unit}
						className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm"
					>
						<span className="font-medium">{unitName(unit.unit)}</span>
						<span className="text-muted-foreground">
							{unit.humidityPercent === undefined
								? "No humidity reading"
								: `${unit.humidityPercent}% humidity`}
						</span>
						{drying && (
							<span className={cn("basis-full text-xs", isFault(unit) && "font-medium text-late")}>
								{drying}
								{unit.dryTemperature === undefined ? "" : ` at ${Math.round(unit.dryTemperature)}°`}
							</span>
						)}
					</li>
				)
			})}
		</ul>
	)
}
