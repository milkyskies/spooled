import { Link } from "@tanstack/react-router"
import { CircleHelp } from "lucide-react"
import { missingText } from "@/features/prints/print-detail-wording"
import { printFacts } from "@/features/shared/print-wording"
import { cn } from "@/lib/utils"
import type { Design } from "@/models/design"
import type { PrintJob } from "@/models/print-job"

interface PrintHeadingProps {
	job: PrintJob
	designs: ReadonlyArray<Pick<Design, "slug" | "name">>
}

export function PrintHeading(props: PrintHeadingProps) {
	const job = props.job
	const missing = missingText(job)
	const reason = job.failureReason ?? (job.outcome === "failed" ? "No reason recorded" : undefined)

	return (
		<header className="flex max-w-3xl flex-col gap-3 wrap-anywhere">
			<div>
				<h1 className="type-sheet">{job.title}</h1>
				<p className={cn("mt-1 type-heading", job.outcome === "failed" && "text-late")}>
					{printFacts(job)}
				</p>
				{reason && <p className="text-sm whitespace-pre-wrap">{reason}</p>}
				{job.designSlug && (
					<Link
						to="/designs/$slug"
						params={{ slug: job.designSlug }}
						className="flex min-h-11 w-fit items-center text-sm font-medium underline underline-offset-4"
					>
						{props.designs.find((design) => design.slug === job.designSlug)?.name ?? job.designSlug}
					</Link>
				)}
			</div>
			{missing && (
				<div className="flex gap-3 tile p-3">
					<CircleHelp aria-hidden className="mt-0.5 size-4 shrink-0" />
					<div className="min-w-0 text-sm">
						<h2 className="font-medium">Needs details</h2>
						<p className="whitespace-pre-wrap">{missing}</p>
					</div>
				</div>
			)}
		</header>
	)
}
