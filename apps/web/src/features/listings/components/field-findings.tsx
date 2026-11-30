import { cn } from "@/lib/utils"
import type { Listing, ListingFinding } from "@/models/listing"

interface FieldFindingsProps {
	listing: Listing
	field: ListingFinding["field"]
}

export function FieldFindings(props: FieldFindingsProps) {
	const findings = props.listing.findings.filter((finding) => finding.field === props.field)

	if (findings.length === 0) return null

	return (
		<ul className="flex flex-col gap-1">
			{findings.map((finding) => (
				<li
					key={finding.message}
					className={cn(
						"text-sm wrap-anywhere",
						finding.blocksLive ? "font-medium text-late" : "text-ticket-foreground/70",
					)}
				>
					{finding.message}
				</li>
			))}
		</ul>
	)
}
