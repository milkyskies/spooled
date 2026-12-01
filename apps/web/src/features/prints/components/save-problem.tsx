import type { ProblemText } from "@/features/prints/edit-wording"

interface SaveProblemProps {
	problem: ProblemText
}

export function SaveProblem(props: SaveProblemProps) {
	return (
		<div role="alert" className="text-sm font-medium text-late wrap-anywhere">
			<p>{props.problem.title}</p>
			{props.problem.lines.length > 0 && (
				<ul className="list-disc pl-5">
					{props.problem.lines.map((line) => (
						<li key={line}>{line}</li>
					))}
				</ul>
			)}
		</div>
	)
}
