import { useQuery } from "@tanstack/react-query"
import { plateLine } from "@/features/now/plate-clearance-wording"
import { Button } from "@/features/shared/ui/button"
import type { PrinterState } from "@/models/printer-status"
import { getPlateClearanceQueryOptions } from "@/services/api/printer/get-plate-clearance-query-options"
import { useClearPlate, useUndoPlateClear } from "@/services/api/printer/use-plate-clearance"

interface PlateClearanceLineProps {
	printer: PrinterState
}

export function PlateClearanceLine(props: PlateClearanceLineProps) {
	// The card must show while the state loads or fails, so this never suspends.
	const { data: clearance } = useQuery(getPlateClearanceQueryOptions())
	const clear = useClearPlate()
	const undo = useUndoPlateClear()

	if (clearance === undefined) return null

	const line = plateLine(clearance, props.printer)

	if (line === undefined) return null

	const busy = clear.isPending || undo.isPending

	return (
		<section aria-label="Build plate" className="flex flex-col gap-1">
			<div role="status" className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-sm font-medium">{line.text}</p>
				{line.action === "clear" ? (
					<Button size="sm" disabled={busy} onClick={() => clear.mutate()}>
						Plate cleared
					</Button>
				) : (
					<Button size="sm" variant="ghost" disabled={busy} onClick={() => undo.mutate()}>
						Not cleared
					</Button>
				)}
			</div>
			{line.warning && <p className="text-sm text-late">{line.warning}</p>}
			{(clear.isError || undo.isError) && (
				<p role="alert" className="text-sm font-medium text-late">
					Could not save. Tap again.
				</p>
			)}
		</section>
	)
}
