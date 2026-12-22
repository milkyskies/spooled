import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft, Maximize2 } from "lucide-react"
import { WrittenBy } from "@/features/assistants/components/written-by"
import { DesignCostSummary } from "@/features/designs/components/design-cost-summary"
import { DesignCostsSection } from "@/features/designs/components/design-costs-section"
import { DesignPictures } from "@/features/designs/components/design-pictures"
import { DesignTasks } from "@/features/designs/components/design-tasks"
import { PictureEditor } from "@/features/designs/components/picture-editor"
import { RenameDesign } from "@/features/designs/components/rename-design"
import { StatusPicker } from "@/features/designs/components/status-picker"
import { useFilamentName } from "@/features/designs/use-filament-name"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { buttonVariants } from "@/features/shared/ui/button"
import type { Design } from "@/models/design"
import { getAllDesignCostsQueryOptions } from "@/services/api/design/get-all-design-costs-query-options"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"

interface DesignFactsProps {
	design: Design
}

interface DesignPageProps {
	slug: string
	onRenamed: (newSlug: string) => void
}

interface DesignPanelProps extends DesignPageProps {
	onClose: () => void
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

function DesignFacts(props: DesignFactsProps) {
	const design = props.design

	return (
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
	)
}

function CostSummary(props: DesignFactsProps) {
	const { data: costs } = useSuspenseQuery(getAllDesignCostsQueryOptions())
	const filamentName = useFilamentName()
	const designCosts = costs.find((entry) => entry.designSlug === props.design.slug)

	if (!designCosts) return null

	return (
		<div className="border-t px-3 py-2">
			<DesignCostSummary costs={designCosts} filamentName={filamentName} />
		</div>
	)
}

const useDesign = (slug: string) => {
	const { data: designs } = useSuspenseQuery(getDesignsQueryOptions())

	return designs.find((entry) => entry.slug === slug)
}

export function DesignPage(props: DesignPageProps) {
	const design = useDesign(props.slug)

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
					<RenameDesign key={`${design.slug}-rename`} design={design} onRenamed={props.onRenamed} />
					<PictureEditor key={design.slug} design={design} />
					<DesignPictures key={`${design.slug}-pictures`} slug={design.slug} />
					<DesignFacts design={design} />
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

export function DesignPanel(props: DesignPanelProps) {
	const design = useDesign(props.slug)

	if (!design) {
		return (
			<DetailPanel label="Design" title={props.slug} onClose={props.onClose}>
				<p className="p-3 text-sm wrap-anywhere">No design is called {props.slug}.</p>
			</DetailPanel>
		)
	}

	return (
		<DetailPanel
			label={design.name}
			title={<h2 className="type-title wrap-anywhere">{design.name}</h2>}
			actions={
				<Link
					to="/designs/$slug"
					params={{ slug: design.slug }}
					aria-label="Open the full page"
					title="Open the full page"
					className={buttonVariants({ variant: "ghost", size: "icon-lg" })}
				>
					<Maximize2 aria-hidden />
				</Link>
			}
			onClose={props.onClose}
		>
			<div className="pt-2">
				<RenameDesign design={design} onRenamed={props.onRenamed} />
			</div>
			<PictureEditor design={design} pictureClassName="aspect-[16/9]" />
			<DesignPictures key={`${design.slug}-pictures`} slug={design.slug} />
			<PanelBoundary>
				<CostSummary design={design} />
			</PanelBoundary>
			<DesignFacts design={design} />
			<div className="border-t p-3">
				<PanelBoundary>
					<DesignCostsSection slug={design.slug} />
				</PanelBoundary>
			</div>
		</DetailPanel>
	)
}
