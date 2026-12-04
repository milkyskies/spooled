import { differenceInSeconds } from "date-fns"
import { useState } from "react"
import { formatClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PrinterStatus } from "@/models/printer-status"
import { TemperatureChart } from "./temperature-chart"

// A value this old shows how old it is.
const staleAfterSeconds = 30

interface PrinterDetailsProps {
	status: PrinterStatus
}

// How fresh the readings are, the door, and the temperature chart behind a tap.
export function PrinterDetails(props: PrinterDetailsProps) {
	const status = props.status
	const [open, setOpen] = useState(false)
	const seen = status.updatedAt
	const old = seen !== undefined && differenceInSeconds(new Date(), seen) > staleAfterSeconds

	return (
		<div className={cn("flex flex-col gap-1", !status.connected && "opacity-60")}>
			{(!status.connected || old) && seen && (
				<p className="text-xs text-muted-foreground">
					{status.connected ? "Values from" : "Not live. Last report at"} {formatClock(seen)}
				</p>
			)}
			{status.doorOpen !== undefined && (
				<p className="text-sm">{status.doorOpen ? "Door open" : "Door closed"}</p>
			)}
			<details className="group" onToggle={(event) => setOpen(event.currentTarget.open)}>
				<summary className="flex min-h-11 cursor-pointer items-center text-sm text-muted-foreground hover:text-foreground lg:min-h-8">
					Temperature chart
				</summary>
				{open && <TemperatureChart />}
			</details>
		</div>
	)
}
