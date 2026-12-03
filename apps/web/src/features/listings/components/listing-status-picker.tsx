import { Option, Schema } from "effect"
import { statusLabels } from "@/features/listings/listing-wording"
import { ChoiceButton } from "@/features/shared/components/choice-button"
import { detailOf, failureText } from "@/models/failure"
import type { Listing, ListingStatus } from "@/models/listing"
import { failureOfError } from "@/services/api/api-failure"
import { useUpdateListing } from "@/services/api/listing/use-update-listing"

interface ListingStatusPickerProps {
	listing: Listing
}

interface RefusalProps {
	error: Error
}

const statuses: ReadonlyArray<ListingStatus> = ["draft", "live", "paused", "ended"]

const Findings = Schema.Array(Schema.Struct({ message: Schema.String }))

function Refusal(props: RefusalProps) {
	const failure = failureOfError(props.error)
	const findings =
		failure.kind === "ListingNotReady" ? detailOf(failure, "findings", Findings) : Option.none()

	if (Option.isNone(findings)) return `The status did not change. ${failureText(failure)}`

	return (
		<>
			This cannot go live yet.
			<ul className="list-disc pl-5">
				{findings.value.map(({ message }) => (
					<li key={message}>{message}</li>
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
