import { Link } from "@tanstack/react-router"
import { TriangleAlert } from "lucide-react"
import { statusFailed } from "@/features/alerts/alert-wording"
import { Panel } from "@/features/shared/components/panel"
import { formatDate, japanClock, japanDay } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { AlertEntry } from "@/models/alert"

interface AlertListProps {
	alerts: ReadonlyArray<AlertEntry>
}

function AlertRow(props: { entry: AlertEntry }) {
	const { entry } = props
	const failed = statusFailed[entry.status]

	return (
		<li className="border-b">
			<Link to={entry.path} className="block py-2 hover:bg-muted">
				<div className="flex items-baseline justify-between gap-3">
					<p className="min-w-0 text-sm font-medium wrap-anywhere">{entry.title}</p>
					<time
						dateTime={entry.createdAt.toISOString()}
						className="shrink-0 text-xs text-muted-foreground"
					>
						{formatDate(japanDay(entry.createdAt))} {japanClock(entry.createdAt)}
					</time>
				</div>
				<p className="text-sm whitespace-pre-line wrap-anywhere">{entry.body}</p>
				<p
					className={cn(
						"flex items-center gap-1.5 text-xs",
						failed ? "font-medium text-late" : "text-muted-foreground",
					)}
				>
					{failed && <TriangleAlert aria-hidden className="size-3.5 shrink-0" />}
					{entry.note}
				</p>
			</Link>
		</li>
	)
}

export function AlertList(props: AlertListProps) {
	return (
		<Panel title="Latest alerts" aside="Japan time">
			{props.alerts.length === 0 ? (
				<p className="text-sm text-muted-foreground">No alerts yet.</p>
			) : (
				<ul>
					{props.alerts.map((entry) => (
						<AlertRow key={entry.id} entry={entry} />
					))}
				</ul>
			)}
		</Panel>
	)
}
