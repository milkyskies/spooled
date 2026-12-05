export type SettingsSection = "hours" | "phone" | "rules" | "phones" | "history" | "assistants"

export const settingsSections: ReadonlyArray<SettingsSection> = [
	"hours",
	"phone",
	"rules",
	"phones",
	"history",
	"assistants",
]

export const sectionLabels: Record<SettingsSection, string> = {
	hours: "Your hours",
	phone: "This phone",
	rules: "Alert rules",
	phones: "Phones",
	history: "Latest alerts",
	assistants: "Assistants",
}

export const sectionHints: Record<SettingsSection, string> = {
	hours: "When runs start, and the gap between them",
	phone: "Allow alerts here, send a test",
	rules: "Events, humidity limit, quiet hours",
	phones: "Every phone that receives alerts",
	history: "What was sent, and whether it arrived",
	assistants: "What Claude, Moss and Muse wrote",
}

export const asSettingsSection = (value: unknown): SettingsSection | undefined =>
	settingsSections.find((section) => section === value)
