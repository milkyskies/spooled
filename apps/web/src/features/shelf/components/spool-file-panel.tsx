import { Link } from "@tanstack/react-router"
import { useId, useRef, useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { Button } from "@/features/shared/ui/button"
import { Checkbox } from "@/features/shared/ui/checkbox"
import { confirmText, decodeSpoolFile, importCountsText } from "@/features/shelf/spool-file"
import { cn } from "@/lib/utils"
import { failureText } from "@/models/failure"
import type { SpoolImportPreview, SpoolImportRow } from "@/models/spool-import"
import { failureOfError } from "@/services/api/api-failure"
import { downloadSpoolExport } from "@/services/api/spool/download-spool-export"
import { useConfirmSpoolImport } from "@/services/api/spool/use-confirm-spool-import"
import { usePreviewSpoolImport } from "@/services/api/spool/use-preview-spool-import"

interface Chosen {
	readonly csv: string
	readonly preview: SpoolImportPreview
}

interface RowProps {
	row: SpoolImportRow
	skipped: boolean
	onSkip: (skip: boolean) => void
}

const outcomeWord = (row: SpoolImportRow) => {
	switch (row.outcome) {
		case "ready":
			return "Ready"
		case "skipped":
			return "Skipped"
		case "error":
			return "Error"
		default: {
			const _exhaustive: never = row.outcome

			return _exhaustive
		}
	}
}

function ImportRow(props: RowProps) {
	const { row } = props
	const id = useId()

	return (
		<li className="flex flex-col gap-1 border-b py-2 text-sm">
			<div className="flex items-baseline justify-between gap-3">
				<span className="min-w-0 font-medium wrap-anywhere">
					{row.filamentKey || "No filament"}, {row.shop}
				</span>
				<span
					className={cn(
						"shrink-0 text-xs",
						row.outcome === "error" ? "font-medium text-late" : "text-muted-foreground",
					)}
				>
					Line {row.line}: {outcomeWord(row)}
				</span>
			</div>
			<p className="text-xs text-muted-foreground">
				{row.purchasedOn}, {row.priceYen} yen, {row.netGrams} g
			</p>
			{row.reason && (
				<p className={cn("text-xs wrap-anywhere", row.outcome === "error" && "text-late")}>
					{row.reason}
				</p>
			)}
			{row.possibleDuplicate && (
				<div className="flex items-center gap-3">
					<Checkbox id={id} checked={props.skipped} onCheckedChange={props.onSkip} />
					<label htmlFor={id} className="text-xs">
						This looks like a spool that is already recorded. Skip it.
					</label>
				</div>
			)}
		</li>
	)
}

export function SpoolFilePanel() {
	const picker = useRef<HTMLInputElement>(null)
	const [chosen, setChosen] = useState<Chosen | undefined>(undefined)
	const [skipLines, setSkipLines] = useState<ReadonlyArray<number>>([])
	const [problem, setProblem] = useState<string | undefined>(undefined)
	const [added, setAdded] = useState<number | undefined>(undefined)
	const preview = usePreviewSpoolImport()
	const confirm = useConfirmSpoolImport()

	const reset = () => {
		setChosen(undefined)
		setSkipLines([])
		setProblem(undefined)
		preview.reset()
		confirm.reset()
	}

	const exportFile = async () => {
		setProblem(undefined)

		await downloadSpoolExport().catch((error: unknown) =>
			setProblem(`The file could not be made. ${failureText(failureOfError(error))}`),
		)
	}

	const chooseFile = async (file: File) => {
		reset()
		setAdded(undefined)

		const csv = decodeSpoolFile(await file.arrayBuffer())

		if (csv === undefined) {
			setProblem("That file is not readable text. Save it as CSV UTF-8 and try again.")

			return
		}

		preview.mutate(csv, {
			onSuccess: (result) => setChosen({ csv, preview: result }),
			onError: (error) => setProblem(failureText(failureOfError(error))),
		})
	}

	const ready = chosen
		? chosen.preview.rows.filter((row) => row.outcome === "ready" && !skipLines.includes(row.line))
		: []

	return (
		<Panel title="Spool file">
			<div className="flex flex-wrap gap-2">
				<Button variant="outline" onClick={exportFile}>
					Export spools
				</Button>
				<Button
					variant="outline"
					disabled={preview.isPending}
					onClick={() => picker.current?.click()}
				>
					Import spools
				</Button>
				<Button variant="outline" render={<Link to="/spools/labels" />}>
					Print labels
				</Button>
				<input
					ref={picker}
					type="file"
					accept=".csv,text/csv"
					className="hidden"
					onChange={(event) => {
						const file = event.target.files?.[0]

						event.target.value = ""

						if (file) void chooseFile(file)
					}}
				/>
			</div>
			{problem && (
				<p role="alert" className="text-sm font-medium text-late">
					{problem}
				</p>
			)}
			{added !== undefined && <p className="text-sm">{confirmText(added)}</p>}
			{chosen && (
				<div className="flex flex-col gap-3">
					<p className="text-sm font-medium">
						{importCountsText(
							chosen.preview.count("ready"),
							chosen.preview.count("skipped"),
							chosen.preview.count("error"),
						)}
					</p>
					{chosen.preview.unknownColumns.length > 0 && (
						<p className="text-xs text-muted-foreground wrap-anywhere">
							Ignored columns: {chosen.preview.unknownColumns.join(", ")}.
						</p>
					)}
					<p className="text-xs text-muted-foreground">
						Import only adds spools. A spool that is already recorded is never changed.
					</p>
					<ul className="tile px-3">
						{chosen.preview.rows.map((row) => (
							<ImportRow
								key={row.line}
								row={row}
								skipped={skipLines.includes(row.line)}
								onSkip={(skip) =>
									setSkipLines(
										skip ? [...skipLines, row.line] : skipLines.filter((line) => line !== row.line),
									)
								}
							/>
						))}
					</ul>
					<div className="flex flex-wrap gap-2">
						<Button
							disabled={ready.length === 0 || confirm.isPending}
							onClick={() =>
								confirm.mutate(
									{ csv: chosen.csv, skipLines },
									{
										onSuccess: (count) => {
											reset()
											setAdded(count)
										},
										onError: (error) => setProblem(failureText(failureOfError(error))),
									},
								)
							}
						>
							Add {ready.length} {ready.length === 1 ? "spool" : "spools"}
						</Button>
						<Button variant="ghost" onClick={reset}>
							Cancel
						</Button>
					</div>
				</div>
			)}
		</Panel>
	)
}
