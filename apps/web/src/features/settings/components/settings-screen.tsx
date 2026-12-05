import type { ReactNode } from "react"
import {
	AlertHistory,
	AlertPhones,
	AlertRules,
	ThisPhoneAlerts,
} from "@/features/alerts/components/alerts"
import { Assistants } from "@/features/assistants/components/assistants"
import { OwnerHoursPanel } from "@/features/queue/components/owner-hours-panel"
import {
	type SettingsSection,
	sectionHints,
	sectionLabels,
	settingsSections,
} from "@/features/settings/settings-sections"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { cn } from "@/lib/utils"

const sectionContent: Record<SettingsSection, () => ReactNode> = {
	hours: () => <OwnerHoursPanel />,
	phone: () => <ThisPhoneAlerts />,
	rules: () => <AlertRules />,
	phones: () => <AlertPhones />,
	history: () => <AlertHistory />,
	assistants: () => <Assistants />,
}

// Forms read best at a measured width; the lists of alerts and writes use the whole column.
const narrowSections = new Set<SettingsSection>(["hours", "phone", "rules", "phones"])

interface SettingsScreenProps {
	section: SettingsSection
	onChoose: (section: SettingsSection) => void
}

export function SettingsScreen(props: SettingsScreenProps) {
	const Content = sectionContent[props.section]

	return (
		<div className="flex flex-col gap-5">
			<h1 className="type-heading border-b pb-1 lg:sr-only">Settings</h1>
			<div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
				<nav
					aria-label="Settings"
					className="lg:sticky lg:top-6"
				>
					<p className="hidden px-3 pb-2 type-heading lg:block">Settings</p>
					<ul className="flex flex-wrap gap-2 lg:flex-col lg:flex-nowrap lg:gap-0.5">
						{settingsSections.map((section) => {
							const chosen = section === props.section

							return (
								<li key={section} className="shrink-0">
									<button
										type="button"
										aria-current={chosen ? "page" : undefined}
										className={cn(
											"flex min-h-9 w-full flex-col items-start rounded-md border border-input px-3 py-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:border-transparent",
											chosen &&
												"border-primary bg-selected text-selected-foreground hover:bg-selected lg:border-transparent",
										)}
										onClick={() => props.onChoose(section)}
									>
										<span className="font-medium whitespace-nowrap">{sectionLabels[section]}</span>
										<span
											className={cn(
												"hidden text-xs lg:block",
												chosen ? "opacity-80" : "text-muted-foreground",
											)}
										>
											{sectionHints[section]}
										</span>
									</button>
								</li>
							)
						})}
					</ul>
				</nav>
				<div className={cn("min-w-0", narrowSections.has(props.section) && "max-w-2xl")}>
					<PanelBoundary key={props.section}>
						<Content />
					</PanelBoundary>
				</div>
			</div>
		</div>
	)
}
