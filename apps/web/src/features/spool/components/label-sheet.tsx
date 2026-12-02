import { useSuspenseQueries } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import { Button } from "@/features/shared/ui/button"
import { SpoolLabel } from "@/features/spool/components/spool-label"
import { spoolAddress } from "@/features/spool/spool-label"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

interface LabelSheetProps {
	// Absent for the labels of every spool that is not empty.
	id?: string
}

export function LabelSheet(props: LabelSheetProps) {
	const [spools, filaments] = useSuspenseQueries({
		queries: [getSpoolsQueryOptions(), getFilamentsQueryOptions()],
	})
	const shown =
		props.id === undefined
			? spools.data.filter((spool) => spool.status !== "empty")
			: spools.data.filter((spool) => spool.id === props.id)
	const example = shown[0]

	return (
		<div className="flex flex-col gap-4">
			<Link
				to={props.id === undefined ? "/shelf" : "/spools/$id"}
				params={props.id === undefined ? {} : { id: props.id }}
				className="-ml-1 flex min-h-11 w-fit items-center gap-1 pr-2 text-sm font-medium hover:underline"
			>
				<ChevronLeft aria-hidden className="size-5" />
				{props.id === undefined ? "Shelf" : "Spool"}
			</Link>
			{example === undefined ? (
				<p className="text-sm">No such spool.</p>
			) : (
				<>
					<div className="flex flex-col gap-1">
						<p className="text-sm">
							Labels are 60 by 30 mm. The code is 22 mm wide and opens the spool in the app.
						</p>
						<p className="text-xs text-muted-foreground wrap-anywhere">
							The codes hold addresses like {spoolAddress(window.location.origin, example.id)}. They
							stop working if the address of spooled changes.
						</p>
					</div>
					<div>
						<Button onClick={() => window.print()}>Print</Button>
					</div>
					<div className="print-sheet flex flex-wrap gap-3">
						{shown.map((spool) => (
							<SpoolLabel
								key={spool.id}
								spool={spool}
								filament={filaments.data.find((entry) => entry.key === spool.filamentKey)}
							/>
						))}
					</div>
				</>
			)}
		</div>
	)
}
