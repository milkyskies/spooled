import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { subjectText, toolText, countText } from "@/features/assistants/write-wording"
import { Panel } from "@/features/shared/components/panel"
import { formatDateOf, japanClock } from "@/lib/format"
import type { AgentWrite, Assistant } from "@/models/agent-write"
import { getAgentWritesQueryOptions } from "@/services/api/assistant/get-agent-writes-query-options"
import { getAssistantsQueryOptions } from "@/services/api/assistant/get-assistants-query-options"

function WriteSubject(props: { write: AgentWrite }) {
	const { write } = props
	const text = subjectText(write)

	if (text === undefined) return null

	if (write.subjectKind === "design" && write.subjectRef !== undefined) {
		return (
			<Link
				to="/designs/$slug"
				params={{ slug: write.subjectRef }}
				className="underline underline-offset-4"
			>
				{text}
			</Link>
		)
	}

	if (write.subjectKind === "listing" && write.subjectRef !== undefined) {
		return (
			<Link
				to="/listings/$id"
				params={{ id: write.subjectRef }}
				className="underline underline-offset-4"
			>
				{text}
			</Link>
		)
	}

	if (write.subjectKind === "printJob" && write.subjectRef !== undefined) {
		return (
			<Link
				to="/prints/$id"
				params={{ id: write.subjectRef }}
				className="underline underline-offset-4"
			>
				{text}
			</Link>
		)
	}

	return <span className="wrap-anywhere">{text}</span>
}

function Writes(props: { name: string }) {
	const { data: writes } = useQuery(getAgentWritesQueryOptions({ actor: props.name }))

	if (writes === undefined) return <p className="py-2 text-sm text-muted-foreground">Loading.</p>

	return (
		<ul className="flex flex-col pb-2">
			{writes.map((write) => (
				<li key={write.id} className="flex flex-col gap-0.5 border-t py-2 text-sm">
					<div className="flex flex-wrap justify-between gap-x-3">
						<span className="font-medium">{toolText(write.tool)}</span>
						<time dateTime={write.at.toISOString()} className="text-muted-foreground">
							{formatDateOf(write.at)} {japanClock(write.at)}
						</time>
					</div>
					<WriteSubject write={write} />
				</li>
			))}
		</ul>
	)
}

function AssistantRow(props: { assistant: Assistant }) {
	const { assistant } = props

	return (
		<li className="border-b">
			<details>
				<summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3">
					<span className="font-medium">{assistant.name}</span>
					<span className="text-sm text-muted-foreground">
						{countText(assistant.writeCount)}, last {formatDateOf(assistant.lastWriteAt)}{" "}
						{japanClock(assistant.lastWriteAt)}
					</span>
				</summary>
				<Writes name={assistant.name} />
			</details>
		</li>
	)
}

export function Assistants() {
	const { data: assistants } = useSuspenseQuery(getAssistantsQueryOptions())

	return (
		<Panel title="Assistants" aside="Japan time">
			{assistants.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					No assistant has written anything through MCP yet.
				</p>
			) : (
				<ul>
					{assistants.map((assistant) => (
						<AssistantRow key={assistant.name} assistant={assistant} />
					))}
				</ul>
			)}
		</Panel>
	)
}
