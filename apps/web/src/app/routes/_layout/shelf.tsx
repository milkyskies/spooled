import { createFileRoute } from "@tanstack/react-router"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { FilamentChecks } from "@/features/shelf/components/filament-checks"
import { RunningLow } from "@/features/shelf/components/running-low"
import { Shelf } from "@/features/shelf/components/shelf"
import { SpoolFilePanel } from "@/features/shelf/components/spool-file-panel"
import { StudioPresetsPanel } from "@/features/shelf/components/studio-presets-panel"

interface ShelfSearch {
	readonly spool?: string
}

export const Route = createFileRoute("/_layout/shelf")({
	validateSearch: (search: Record<string, unknown>): ShelfSearch =>
		typeof search.spool === "string" && search.spool !== "" ? { spool: search.spool } : {},
	component: ShelfPage,
})

function ShelfPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	return (
		<PanelBoundary>
			<Shelf
				selectedId={search.spool}
				onSelect={(spool) =>
					void navigate({ search: { spool }, replace: true, resetScroll: false })
				}
				onShow={(spool) => void navigate({ search: { spool } })}
				onOpen={(id) => void navigate({ to: "/spools/$id", params: { id } })}
				onClose={() => void navigate({ search: {}, replace: true, resetScroll: false })}
			>
				<div className="grid gap-8 lg:grid-cols-2">
					<PanelBoundary>
						<RunningLow />
					</PanelBoundary>
					<PanelBoundary>
						<SpoolFilePanel />
					</PanelBoundary>
				</div>
				<PanelBoundary>
					<FilamentChecks />
				</PanelBoundary>
				<PanelBoundary>
					<StudioPresetsPanel />
				</PanelBoundary>
			</Shelf>
		</PanelBoundary>
	)
}
