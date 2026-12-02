import { TriangleAlert } from "lucide-react"
import { Warning } from "@/features/shared/components/warning"
import type { PrinterStatus } from "@/models/printer-status"
import { faultWording } from "../fault-wording"

interface PrinterFaultsProps {
	status: PrinterStatus
}

export function PrinterFaults(props: PrinterFaultsProps) {
	const wording = faultWording(props.status.faults)

	if (!wording) return null

	return (
		<Warning icon={TriangleAlert} title={wording.title}>
			{wording.lines.map((line) => (
				<li key={line}>{line}</li>
			))}
		</Warning>
	)
}
