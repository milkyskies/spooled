import { createFileRoute } from "@tanstack/react-router"
import { SettingsScreen } from "@/features/settings/components/settings-screen"
import { asSettingsSection, type SettingsSection } from "@/features/settings/settings-sections"

interface SettingsSearch {
	readonly section?: SettingsSection
}

export const Route = createFileRoute("/_layout/settings")({
	validateSearch: (search: Record<string, unknown>): SettingsSearch => {
		const section = asSettingsSection(search.section)

		return section === undefined ? {} : { section }
	},
	component: SettingsPage,
})

function SettingsPage() {
	const search = Route.useSearch()
	const navigate = Route.useNavigate()

	return (
		<SettingsScreen
			section={search.section ?? "hours"}
			onChoose={(section) => void navigate({ search: { section }, replace: true })}
		/>
	)
}
