import { Link } from "@tanstack/react-router"
import type { LastPrint } from "@/features/printer/rail-view"

interface PrinterReadyProps {
	last: LastPrint | undefined
	headlineClassName: string
}

export function PrinterReady(props: PrinterReadyProps) {
	return (
		<div className="flex flex-col gap-1">
			<p className={props.headlineClassName}>Ready</p>
			{props.last !== undefined && (
				<Link
					to="/prints/$id"
					params={{ id: props.last.id }}
					className="text-xs text-muted-foreground wrap-anywhere hover:underline"
				>
					{props.last.text}
				</Link>
			)}
		</div>
	)
}
