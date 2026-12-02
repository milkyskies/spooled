import { useQuery } from "@tanstack/react-query"
import { countText, toolText } from "@/features/assistants/write-wording"
import { formatDateOf, japanClock } from "@/lib/format"
import type { AgentWriteSubjectKind } from "@/models/agent-write"
import { getAgentWritesQueryOptions } from "@/services/api/assistant/get-agent-writes-query-options"

interface WrittenByProps {
	kind: AgentWriteSubjectKind
	reference: string
}

// An assistant's write is kept at the moment it is made, so a record changed in the app has no line here.
export function WrittenBy(props: WrittenByProps) {
	const { data: writes } = useQuery(
		getAgentWritesQueryOptions({ subject: { kind: props.kind, ref: props.reference } }),
	)
	const latest = writes?.[0]

	if (writes === undefined || latest === undefined) return null

	return (
		<details className="text-sm">
			<summary className="flex min-h-11 cursor-pointer items-center">
				Last written by {latest.actor}, {formatDateOf(latest.at)} {japanClock(latest.at)} ·{" "}
				{countText(writes.length)}
			</summary>
			<ul className="flex flex-col gap-1 pb-2">
				{writes.map((write) => (
					<li key={write.id} className="flex flex-wrap justify-between gap-x-3">
						<span>
							{toolText(write.tool)} by {write.actor}
						</span>
						<time dateTime={write.at.toISOString()} className="text-muted-foreground">
							{formatDateOf(write.at)} {japanClock(write.at)}
						</time>
					</li>
				))}
			</ul>
		</details>
	)
}
