import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import { WrittenBy } from "@/features/assistants/components/written-by"
import { DesignCostsSection } from "@/features/designs/components/design-costs-section"
import { DesignTasks } from "@/features/designs/components/design-tasks"
import { PictureEditor } from "@/features/designs/components/picture-editor"
import { RenameDesign } from "@/features/designs/components/rename-design"
import { StatusPicker } from "@/features/designs/components/status-picker"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"

interface DesignSheetProps {
	slug: string
}

function BackToDesigns() {
	return (
		<Link
			to="/designs"
			className="-ml-1 flex min-h-11 w-fit items-center gap-1 pr-2 text-sm font-medium hover:underline"
		>
			<ChevronLeft aria-hidden className="size-5" />
			All designs
		</Link>
	)
}

export function DesignSheet(props: DesignSheetProps) {
	const { data: designs } = useSuspenseQuery(getDesignsQueryOptions())
	const design = designs.find((entry) => entry.slug === props.slug)

	if (!design) {
		return (
			<div className="flex flex-col gap-2">
				<BackToDesigns />
				<p className="text-sm wrap-anywhere">No design is called {props.slug}.</p>
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-3">
			<BackToDesigns />
			<div className="grid items-start gap-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
				<article className="flex min-w-0 flex-col tile">
					<h1 className="px-3 pt-3 pb-2 type-sheet wrap-anywhere">{design.name}</h1>
					<RenameDesign key={design.slug} design={design} />
					<PictureEditor key={design.slug} design={design} />
					<div className="flex flex-col gap-4 border-t p-3">
						<WrittenBy kind="design" reference={design.slug} />
						<StatusPicker design={design} />
						<PanelBoundary>
							<DesignTasks key={design.slug} design={design} />
						</PanelBoundary>
						{design.notes && (
							<div>
								<h2 className="text-sm font-medium">Notes</h2>
								<p className="text-sm whitespace-pre-wrap wrap-anywhere">{design.notes}</p>
							</div>
						)}
					</div>
				</article>
				<div className="min-w-0">
					<PanelBoundary>
						<DesignCostsSection slug={design.slug} />
					</PanelBoundary>
				</div>
			</div>
		</div>
	)
}
