import { createFileRoute } from "@tanstack/react-router"
import { DesignPage } from "@/features/designs/components/design-detail"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/designs/$slug")({
	component: DesignRoute,
})

function DesignRoute() {
	const params = Route.useParams()
	const navigate = Route.useNavigate()

	return (
		<PanelBoundary>
			<DesignPage
				slug={params.slug}
				onRenamed={(newSlug) =>
					void navigate({ to: "/designs/$slug", params: { slug: newSlug }, replace: true })
				}
			/>
		</PanelBoundary>
	)
}
