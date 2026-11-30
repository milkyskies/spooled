import { positionLabels } from "@/features/shared/printer-setup"
import type { FilamentWarning } from "@/models/queue-entry"

export const filamentWarningTexts = (warning: FilamentWarning): ReadonlyArray<string> => {
	// Both sides print on the one fitted build plate.
	const bedName = warning.untestedOn[0]?.bedName
	const sides = warning.untestedOn
		.map((setup) => `the ${positionLabels[setup.position].toLowerCase()} (${setup.nozzleName})`)
		.join(" or ")

	return [
		...(warning.noLimits ? [`${warning.filamentName} has no limits.`] : []),
		...(bedName ? [`${warning.filamentName} is not tested on ${sides} with ${bedName}.`] : []),
	]
}
