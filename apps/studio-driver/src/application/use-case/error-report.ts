import type { Command } from "../../domain/models/command"
import type { Failure } from "../../domain/models/failure"
import type { ErrorReport } from "../../domain/services/error-inbox"

// The inbox refuses a report with a field over its limit, so each field is cut to fit rather than lost.
const LIMITS = { fingerprint: 200, kind: 64, message: 2000, fix: 1000, evidence: 500 } as const

const cut = (text: string, limit: number) => (text.length <= limit ? text : text.slice(0, limit))

// The evidence folder, or else a screenshot. Only an absolute path: a note such as "could not be saved" would make the inbox refuse the whole report.
const evidenceOf = (failure: Failure): string | undefined => {
	const detail = failure.detail ?? {}
	const shots = Object.keys(detail)
		.filter((key) => key.startsWith("screenshot"))
		.sort()
		.map((key) => detail[key])
	const found = [detail.evidence, ...shots].find(
		(value): value is string => value?.startsWith("/") === true && value.length <= LIMITS.evidence,
	)

	return found
}

// One failed command as an error report. The command id is the event id, so the inbox counts a command once. The fingerprint groups the same failure of the same command.
export const failureReport = (id: string, kind: Command["kind"], failure: Failure): ErrorReport => {
	const evidence = evidenceOf(failure)

	return {
		project: "spooled",
		eventId: id,
		fingerprint: cut(`driver:${failure.kind}:${kind}`, LIMITS.fingerprint),
		kind: cut(failure.kind, LIMITS.kind),
		message: cut(failure.message === "" ? failure.kind : failure.message, LIMITS.message),
		...(failure.fix === undefined || failure.fix === ""
			? {}
			: { fix: cut(failure.fix, LIMITS.fix) }),
		...(evidence === undefined ? {} : { evidence }),
		occurredAt: new Date().toISOString(),
	}
}
