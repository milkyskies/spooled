import { Check } from "lucide-react"
import { statusLabels } from "@/features/listings/listing-wording"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"
import type { Listing, ListingStatus } from "@/models/listing"
import { ListingNotReady } from "@/services/api/listing/listing-not-ready"
import { useUpdateListing } from "@/services/api/listing/use-update-listing"

interface ListingStatusPickerProps {
	listing: Listing
}

interface RefusalProps {
	error: Error
}

const statuses: ReadonlyArray<ListingStatus> = ["draft", "live", "paused", "ended"]

function Refusal(props: RefusalProps) {
	if (!(props.error instanceof ListingNotReady)) return "The status did not change. Try again."

	return (
		<>
			This cannot go live yet.
			<ul className="list-disc pl-5">
				{props.error.reasons.map((reason) => (
					<li key={reason}>{reason}</li>
				))}
			</ul>
		</>
	)
}

export function ListingStatusPicker(props: ListingStatusPickerProps) {
	const update = useUpdateListing()

	const choose = (status: ListingStatus) => {
		// A second tap waits for the first answer, because two requests for one listing could arrive in either order.
		if (update.isPending || status === props.listing.status) return

		update.mutate({ listingId: props.listing.id, change: { status } })
	}

	return (
		<div className="px-3 pb-3">
			<fieldset className="grid grid-cols-4">
				<legend className="pb-1 text-sm font-medium">Status</legend>
				{statuses.map((status) => {
					const pressed = props.listing.status === status

					return (
						<Button
							key={status}
							variant="ghost"
							aria-pressed={pressed}
							aria-disabled={update.isPending || undefined}
							className={cn(
								"gap-1 rounded-none px-1 font-heading text-lg font-semibold uppercase text-ticket-foreground/70 focus-visible:z-10",
								pressed &&
									"bg-foreground font-bold text-background hover:bg-foreground hover:text-background",
							)}
							onClick={() => choose(status)}
						>
							{pressed && <Check aria-hidden strokeWidth={3} />}
							{statusLabels[status]}
						</Button>
					)
				})}
			</fieldset>
			{update.isError && (
				<div role="alert" className="pt-1 text-sm font-medium text-late wrap-anywhere">
					<Refusal error={update.error} />
				</div>
			)}
		</div>
	)
}
