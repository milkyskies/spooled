import { statusLabels } from "@/features/listings/listing-wording"
import { ChoiceButton } from "@/features/shared/components/choice-button"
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
						<ChoiceButton
							key={status}
							pressed={pressed}
							waiting={update.isPending}
							onClick={() => choose(status)}
						>
							{statusLabels[status]}
						</ChoiceButton>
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
