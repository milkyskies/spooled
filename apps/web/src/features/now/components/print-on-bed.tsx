import { BedPlatePicture } from "@/features/now/components/bed-plate-picture"
import type { RailView } from "@/features/printer/rail-view"
import type { PlatePictureSize } from "@/features/shared/components/plate-picture"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"
import type { PrinterStatus } from "@/models/printer-status"
import { useClearPlate } from "@/services/api/printer/use-plate-clearance"

interface PrintOnBedProps {
	status: PrinterStatus
	view: Extract<RailView, { kind: "on-bed" }>
	size: PlatePictureSize
	headlineClassName: string
}

// A finished or failed print still on the plate: when it ended, what is on the bed, and the one button that frees the printer.
export function PrintOnBed(props: PrintOnBedProps) {
	const clear = useClearPlate()
	const { view } = props

	return (
		<section aria-label="Build plate" className="flex flex-col gap-2">
			<p
				role="status"
				className={cn(props.headlineClassName, view.failed ? "text-late" : "text-live")}
			>
				{view.headline}
			</p>
			<div className="flex items-center gap-3">
				<BedPlatePicture status={props.status} size={props.size} />
				<p className="min-w-0 text-sm wrap-anywhere">{view.onBed}</p>
			</div>
			{view.warning !== undefined && <p className="text-sm text-late">{view.warning}</p>}
			<Button className="self-start" disabled={clear.isPending} onClick={() => clear.mutate()}>
				Plate cleared
			</Button>
			{clear.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					Could not save. Tap again.
				</p>
			)}
		</section>
	)
}
