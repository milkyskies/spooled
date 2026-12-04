import { Link } from "@tanstack/react-router"
import { DesignCostSummary } from "@/features/designs/components/design-cost-summary"
import { PictureBoard } from "@/features/designs/components/picture-board"
import type { FilamentName } from "@/features/designs/cost-wording"
import { statusLabels } from "@/features/designs/design-groups"
import { cn } from "@/lib/utils"
import type { Design } from "@/models/design"
import type { DesignCosts } from "@/models/design-costs"

interface DesignTagProps {
	design: Design
	costs: DesignCosts | undefined
	filamentName: FilamentName
}

export function DesignTag(props: DesignTagProps) {
	const design = props.design
	const retired = design.status === "retired"

	return (
		<li className="flex">
			<Link
				to="/designs/$slug"
				params={{ slug: design.slug }}
				className="group grid w-full min-w-0 tile overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:grid-rows-[auto_1fr]"
			>
				<PictureBoard
					design={design}
					fit="cover"
					className={cn(
						"max-sm:border-r sm:border-b",
						retired ? "sm:aspect-[3/1]" : "sm:aspect-[4/3]",
						retired && "grayscale",
					)}
				/>
				<div className="flex min-w-0 flex-col gap-1.5 px-3 pt-2 pb-2">
					<div className="flex flex-wrap items-baseline justify-between gap-x-3">
						<h3 className="min-w-0 type-title wrap-anywhere group-hover:underline">
							{design.name}
						</h3>
						<p className="text-sm font-medium text-muted-foreground">
							{statusLabels[design.status]}
						</p>
					</div>
					{design.firstOpenTask !== undefined && (
						<div className="border-l-2 border-input pl-2 text-sm">
							<p className="line-clamp-4 font-medium wrap-anywhere">{design.firstOpenTask}</p>
							<p className="text-muted-foreground">
								{design.openTaskCount === 1 ? "1 open task" : `${design.openTaskCount} open tasks`}
							</p>
						</div>
					)}
					<div className="mt-auto">
						{props.costs && (
							<DesignCostSummary costs={props.costs} filamentName={props.filamentName} />
						)}
					</div>
				</div>
			</Link>
		</li>
	)
}
