import { useQuery } from "@tanstack/react-query"
import { PlatePicture, type PlatePictureSize } from "@/features/shared/components/plate-picture"
import type { PrinterStatus } from "@/models/printer-status"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"

interface BedPlatePictureProps {
	status: PrinterStatus
	size: PlatePictureSize
}

// The printer names only its plate, so the picture comes from the queue run spooled matched to the print. A plain query keeps the printer readings on screen while the queue loads.
export function BedPlatePicture(props: BedPlatePictureProps) {
	const queue = useQuery(getQueueQueryOptions())
	const entry = queue.data?.find((queued) => queued.id === props.status.queueEntryId)

	if (entry === undefined) return null

	return <PlatePicture plateId={entry.plateId} name={entry.title} size={props.size} />
}
