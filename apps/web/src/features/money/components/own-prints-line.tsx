import { useSuspenseQuery } from "@tanstack/react-query"
import { ownPrintsSummary } from "@/features/money/own-prints-summary"
import { getOwnPrintsQueryOptions } from "@/services/api/report/get-own-prints-query-options"

interface OwnPrintsLineProps {
	year?: number
}

export function OwnPrintsLine(props: OwnPrintsLineProps) {
	const { data: own } = useSuspenseQuery(getOwnPrintsQueryOptions(props.year))

	return (
		<div className="flex max-w-md flex-col gap-1">
			<p className="text-sm font-medium">{ownPrintsSummary(own)}</p>
			{own.printCount > 0 && (
				<p className="text-xs text-muted-foreground">
					This filament is also counted in the totals as a purchase.
				</p>
			)}
		</div>
	)
}
