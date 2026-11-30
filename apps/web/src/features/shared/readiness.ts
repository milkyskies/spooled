import type { CheckKind, CheckState, Readiness, ReadinessCheck } from "@/models/readiness"

export const checkLabels: Record<CheckKind, string> = {
	slice: "Slice",
	setup: "Printer setup",
	temperatures: "Temperatures",
	filament: "Filament left",
	tested: "Filament test",
	tasks: "Open tasks",
}

export type UnmetCheck = ReadinessCheck & { readonly state: Exclude<CheckState, "pass"> }

export const unmetLabels: Record<UnmetCheck["state"], string> = {
	fail: "Not passed",
	unknown: "Not known",
}

const isUnmet = (check: ReadinessCheck): check is UnmetCheck => check.state !== "pass"

const withState = (readiness: Readiness, state: UnmetCheck["state"]) =>
	readiness.checks.filter(isUnmet).filter((check) => check.state === state)

// What failed comes before what is only not known.
export const unmetChecks = (readiness: Readiness): ReadonlyArray<UnmetCheck> => [
	...withState(readiness, "fail"),
	...withState(readiness, "unknown"),
]

export type ReadinessMarkKind = "ready" | "failed" | "unknown"

export const markOf = (readiness: Readiness): ReadinessMarkKind => {
	if (readiness.ready) return "ready"

	return withState(readiness, "fail").length > 0 ? "failed" : "unknown"
}

const namedChecks = (label: string, checks: ReadonlyArray<UnmetCheck>) =>
	checks.length === 0
		? []
		: [`${label}: ${checks.map((check) => checkLabels[check.kind].toLowerCase()).join(", ")}.`]

export const printAnywayQuestion = (readiness: Readiness): string =>
	[
		...namedChecks(unmetLabels.fail, withState(readiness, "fail")),
		...namedChecks(unmetLabels.unknown, withState(readiness, "unknown")),
		"Print it anyway?",
	].join(" ")
