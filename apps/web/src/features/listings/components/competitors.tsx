import { useSuspenseQuery } from "@tanstack/react-query"
import { ExternalLink, Plus } from "lucide-react"
import { useState } from "react"
import {
	type CompetitorListing,
	groupByCompetitor,
	priceChange,
} from "@/features/listings/competitor-groups"
import { CompetitorForm } from "@/features/listings/components/competitor-form"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { formatDateOf, formatYen, japanClock } from "@/lib/format"
import type { Listing } from "@/models/listing"
import { getCompetitorSnapshotsQueryOptions } from "@/services/api/competitor/get-competitor-snapshots-query-options"
import { useDeleteCompetitorSnapshot } from "@/services/api/competitor/use-delete-competitor-snapshot"

interface CompetitorsProps {
	listing: Listing
}

function changeText(change: number | undefined) {
	if (change === undefined) return "first seen"
	if (change === 0) return "no change"

	return `${change > 0 ? "+" : "−"}${formatYen(Math.abs(change))}`
}

function CompetitorEntry(props: { competitor: CompetitorListing; listingId: string }) {
	const { competitor } = props
	const remove = useDeleteCompetitorSnapshot()
	const latest = competitor.history[0]

	if (latest === undefined) return null

	return (
		<li className="flex flex-col gap-1 border-b py-2">
			<div className="flex flex-wrap items-baseline justify-between gap-x-3">
				<h3 className="font-medium wrap-anywhere">{competitor.shopName}</h3>
				<a
					href={competitor.url}
					target="_blank"
					rel="noreferrer"
					className="flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4"
				>
					Open
					<ExternalLink aria-hidden className="size-4" />
				</a>
			</div>
			<p lang="ja" className="text-sm [line-break:strict] wrap-anywhere">
				{latest.title}
			</p>
			<p className="text-sm">
				{formatYen(latest.priceYen)}{" "}
				<span className="text-muted-foreground">
					({changeText(priceChange(competitor.history, 0))})
				</span>
			</p>
			<details className="text-sm">
				<summary className="flex min-h-11 cursor-pointer items-center">
					History, {competitor.history.length}
				</summary>
				<ul className="flex flex-col pb-1">
					{competitor.history.map((snapshot, index) => (
						<li key={snapshot.id} className="flex flex-col gap-0.5 border-t py-2">
							<div className="flex flex-wrap justify-between gap-x-3">
								<span>
									{formatYen(snapshot.priceYen)}{" "}
									<span className="text-muted-foreground">
										({changeText(priceChange(competitor.history, index))})
									</span>
								</span>
								<time dateTime={snapshot.takenAt.toISOString()} className="text-muted-foreground">
									{formatDateOf(snapshot.takenAt)} {japanClock(snapshot.takenAt)}
								</time>
							</div>
							{snapshot.title !== latest.title && (
								<span lang="ja" className="wrap-anywhere">
									{snapshot.title}
								</span>
							)}
							{snapshot.imageUrls.length > 0 && (
								<span className="text-muted-foreground">
									{snapshot.imageUrls.length} {snapshot.imageUrls.length === 1 ? "image" : "images"}
								</span>
							)}
							{snapshot.note !== undefined && (
								<span className="wrap-anywhere">{snapshot.note}</span>
							)}
							<div className="flex items-center justify-between gap-3 text-muted-foreground">
								<span>Saved by {snapshot.savedBy}</span>
								<Button
									variant="destructive"
									disabled={remove.isPending}
									onClick={() => remove.mutate({ id: snapshot.id, listingId: props.listingId })}
								>
									Delete
								</Button>
							</div>
						</li>
					))}
				</ul>
				{remove.isError && (
					<p role="alert" className="text-sm font-medium text-late">
						{problemText("The snapshot was not deleted", remove.error)}
					</p>
				)}
			</details>
		</li>
	)
}

export function Competitors(props: CompetitorsProps) {
	const { listing } = props
	const { data: snapshots } = useSuspenseQuery(getCompetitorSnapshotsQueryOptions(listing.id))
	const [adding, setAdding] = useState(false)
	const competitors = groupByCompetitor(snapshots)

	return (
		<Panel title="Competitors" aside={`Ours: ${formatYen(listing.priceYen)}`}>
			{competitors.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					Nothing saved yet. Paste what a competitor's page shows, or an assistant saves it through
					MCP. spooled never opens a shop's page itself.
				</p>
			) : (
				<ul>
					{competitors.map((competitor) => (
						<CompetitorEntry key={competitor.url} competitor={competitor} listingId={listing.id} />
					))}
				</ul>
			)}
			{adding ? (
				<div className="tile">
					<CompetitorForm listingId={listing.id} onClose={() => setAdding(false)} />
				</div>
			) : (
				<Button variant="outline" onClick={() => setAdding(true)}>
					<Plus aria-hidden />
					Save a snapshot
				</Button>
			)}
		</Panel>
	)
}
