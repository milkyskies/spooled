import { Plus, X } from "lucide-react"
import { useId, useRef } from "react"
import type { EditNames } from "@/features/prints/edit-wording"
import { type SpoolDraft, spoolUses, totalGrams } from "@/features/prints/print-draft"
import { moveText, spoolMoves } from "@/features/prints/spool-effect"
import { spoolChoiceText } from "@/features/prints/spool-names"
import { Button } from "@/features/shared/ui/button"
import { Checkbox } from "@/features/shared/ui/checkbox"
import { FieldError } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { formatGrams } from "@/lib/format"
import type { PrintJob } from "@/models/print-job"
import type { PrinterSlot } from "@/models/printer-slot"
import type { Spool } from "@/models/spool"
import type { SpoolCharge } from "@/models/spool-charge"

interface SpoolRowsProps {
	seen: PrintJob
	rows: ReadonlyArray<SpoolDraft>
	problems: ReadonlyMap<string, string>
	showProblems: boolean
	names: EditNames
	spools: ReadonlyArray<Spool>
	slots: ReadonlyArray<PrinterSlot>
	charges: ReadonlyArray<SpoolCharge>
	changeSpoolWeights: boolean
	onRows: (rows: ReadonlyArray<SpoolDraft>) => void
	onChangeSpoolWeights: (change: boolean) => void
}

interface SpoolRowProps {
	row: SpoolDraft
	problem: string | undefined
	choices: ReadonlyArray<{ readonly id: string; readonly text: string }>
	onRow: (row: SpoolDraft) => void
	onRemove: () => void
}

function SpoolRow(props: SpoolRowProps) {
	const { row, problem } = props
	const problemId = useId()
	const invalid = problem !== undefined || undefined

	return (
		<li className="flex flex-col gap-1 py-2">
			<div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 @sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
				<NativeSelect
					aria-label="Spool"
					aria-invalid={invalid}
					aria-describedby={problem && problemId}
					className="col-span-2 w-full @sm:col-span-1"
					value={row.spoolId}
					onChange={(event) => props.onRow({ ...row, spoolId: event.target.value })}
				>
					{row.spoolId === "" && <NativeSelectOption value="">Choose a spool</NativeSelectOption>}
					{props.choices.map((choice) => (
						<NativeSelectOption key={choice.id} value={choice.id}>
							{choice.text}
						</NativeSelectOption>
					))}
				</NativeSelect>
				<div className="relative">
					<Input
						aria-label="Grams"
						aria-invalid={invalid}
						aria-describedby={problem && problemId}
						inputMode="decimal"
						autoComplete="off"
						className="pr-8"
						value={row.grams}
						onChange={(event) => props.onRow({ ...row, grams: event.target.value })}
					/>
					<span
						aria-hidden
						className="absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground"
					>
						g
					</span>
				</div>
				<Button
					variant="outline"
					className="size-11 px-0"
					aria-label="Remove this spool"
					onClick={props.onRemove}
				>
					<X aria-hidden />
				</Button>
			</div>
			{problem && <FieldError id={problemId}>{problem}</FieldError>}
		</li>
	)
}

export function SpoolRows(props: SpoolRowsProps) {
	const { rows, spools, names } = props
	const added = useRef(0)
	const moves = spoolMoves(props.seen.spools, spoolUses(rows), spools, props.charges)
	const complete = props.problems.size === 0

	const textOf = (spoolId: string) => {
		const spool = spools.find((entry) => entry.id === spoolId)

		return spool === undefined
			? `${names.spool(spoolId)}, deleted`
			: spoolChoiceText(spool, names, props.slots)
	}

	const choicesOf = (row: SpoolDraft) => {
		const elsewhere = new Set(
			rows.filter((other) => other.row !== row.row).map((other) => other.spoolId),
		)
		const known = spools.filter((spool) => !elsewhere.has(spool.id)).map((spool) => spool.id)
		const ids = row.spoolId === "" || known.includes(row.spoolId) ? known : [row.spoolId, ...known]

		return ids
			.map((id) => ({ id, text: textOf(id) }))
			.toSorted((left, right) => left.text.localeCompare(right.text))
	}

	const change = (changed: SpoolDraft) =>
		props.onRows(rows.map((row) => (row.row === changed.row ? changed : row)))

	const add = () => {
		added.current += 1
		props.onRows([...rows, { row: `added-${added.current}`, spoolId: "", grams: "" }])
	}

	return (
		<div className="flex flex-col gap-2">
			{rows.length === 0 && <p className="text-sm text-muted-foreground">No spool recorded</p>}
			<ul className="divide-y empty:hidden">
				{rows.map((row) => (
					<SpoolRow
						key={row.row}
						row={row}
						problem={props.showProblems ? props.problems.get(row.row) : undefined}
						choices={choicesOf(row)}
						onRow={change}
						onRemove={() => props.onRows(rows.filter((other) => other.row !== row.row))}
					/>
				))}
			</ul>
			{spoolUses(rows).length > 1 && (
				<p className="text-sm text-muted-foreground">
					Together {formatGrams(totalGrams(rows))}
					{props.seen.grams !== undefined && `, was ${formatGrams(props.seen.grams)}`}.
				</p>
			)}
			<Button variant="outline" className="w-fit" onClick={add}>
				<Plus aria-hidden />
				Add a spool
			</Button>
			{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
			<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
				<Checkbox
					checked={props.changeSpoolWeights}
					onCheckedChange={(checked) => props.onChangeSpoolWeights(checked)}
				/>
				Also change the spool weight
			</label>
			<div aria-live="polite" className="text-sm">
				{complete && moves.length > 0 && !props.changeSpoolWeights && (
					<p className="tile p-3 font-medium">The spool weights stay as they are.</p>
				)}
				{complete && moves.length > 0 && props.changeSpoolWeights && (
					<ul className="flex flex-col gap-1 tile p-3">
						{moves.map((move) => {
							const text = moveText(move)

							return (
								<li key={move.spoolId} className="wrap-anywhere">
									<span className="font-medium">{names.spool(move.spoolId)}</span> {text.change}
									{text.limit && <p className="font-medium text-late">{text.limit}</p>}
								</li>
							)
						})}
					</ul>
				)}
			</div>
		</div>
	)
}
