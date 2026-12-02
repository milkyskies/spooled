import { differenceInSeconds } from "date-fns"
import { useState } from "react"
import { formatClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Heater, PrinterStatus } from "@/models/printer-status"
import { TemperatureChart } from "./temperature-chart"

// A value this old shows how old it is.
const staleAfterSeconds = 30

const degrees = (heater: Heater) => {
	const reached = `${Math.round(heater.current)}°`

	return heater.target === undefined || heater.target === 0
		? reached
		: `${reached} of ${Math.round(heater.target)}°`
}

const heaters = (status: PrinterStatus) =>
	[
		{ label: "Nozzle", heater: status.nozzle },
		{ label: "Bed", heater: status.bed },
		{ label: "Chamber", heater: status.chamber },
	].flatMap(({ label, heater }) =>
		heater === undefined ? [] : [{ label, value: degrees(heater) }],
	)

interface PrinterDetailsProps {
	status: PrinterStatus
}

export function PrinterDetails(props: PrinterDetailsProps) {
	const status = props.status
	const [open, setOpen] = useState(false)
	const temperatures = heaters(status)
	const factLine = [
		status.doorOpen === undefined ? undefined : status.doorOpen ? "Door open" : "Door closed",
		...status.fans.map((fan) => `${fan.name} fan ${fan.percent}%`),
	].filter((fact) => fact !== undefined)
	const seen = status.updatedAt
	const old = seen !== undefined && differenceInSeconds(new Date(), seen) > staleAfterSeconds

	if (!status.stage && temperatures.length === 0 && factLine.length === 0) return null

	return (
		<div className={cn("flex flex-col gap-2", !status.connected && "opacity-60")}>
			{status.stage && <p className="text-sm font-medium">{status.stage}</p>}
			{temperatures.length > 0 && (
				<dl className="grid grid-cols-3 gap-2">
					{temperatures.map((temperature) => (
						<div key={temperature.label} className="flex flex-col">
							<dt className="text-xs text-muted-foreground">{temperature.label}</dt>
							<dd className="text-sm font-medium">{temperature.value}</dd>
						</div>
					))}
				</dl>
			)}
			{(!status.connected || old) && seen && (
				<p className="text-xs text-muted-foreground">
					{status.connected ? "Values from" : "Not live. Last report at"} {formatClock(seen)}
				</p>
			)}
			<details className="group" onToggle={(event) => setOpen(event.currentTarget.open)}>
				<summary className="flex min-h-11 cursor-pointer items-center text-sm text-muted-foreground">
					Door, fans and temperature chart
				</summary>
				<div className="flex flex-col gap-3 pb-1">
					{factLine.length > 0 && <p className="text-sm">{factLine.join(" · ")}</p>}
					{open && <TemperatureChart />}
				</div>
			</details>
		</div>
	)
}
