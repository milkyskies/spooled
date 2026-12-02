import { createFileRoute } from "@tanstack/react-router"
import { AnswerSheet } from "@/features/prints/components/answer-sheet"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/prints/$id_/answer")({
	validateSearch: (search: Record<string, unknown>) => ({
		token: typeof search.token === "string" ? search.token : undefined,
	}),
	component: AnswerPage,
})

function AnswerPage() {
	const params = Route.useParams()
	const search = Route.useSearch()

	return (
		<PanelBoundary>
			<AnswerSheet id={params.id} token={search.token} />
		</PanelBoundary>
	)
}
