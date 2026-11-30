import { useId, useState } from "react"
import { WhoPicker } from "@/features/shared/components/who-picker"
import { fitsSide, nozzleFacts } from "@/features/shared/printer-setup"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { Textarea } from "@/features/shared/ui/textarea"
import { knownBed, knownNozzle, testProblem } from "@/features/shelf/filament-checks"
import type { Bed } from "@/models/bed"
import type { Filament } from "@/models/filament"
import type { Fitted, NozzlePosition } from "@/models/fitted"
import type { Nozzle } from "@/models/nozzle"
import { useRecordFilamentTest } from "@/services/api/filament-test/use-record-filament-test"

interface RecordTestFormProps {
	filament: Filament
	fitted: Fitted
	nozzles: ReadonlyArray<Nozzle>
	beds: ReadonlyArray<Bed>
	onSaved: () => void
}

const positionOptions = [
	{ value: "left-nozzle", label: "Left" },
	{ value: "right-nozzle", label: "Right" },
] as const

export function RecordTestForm(props: RecordTestFormProps) {
	const id = useId()
	const [position, setPosition] = useState<NozzlePosition>(
		!knownNozzle(props.fitted, "left-nozzle") && knownNozzle(props.fitted, "right-nozzle")
			? "right-nozzle"
			: "left-nozzle",
	)
	const [nozzleKey, setNozzleKey] = useState(knownNozzle(props.fitted, position)?.key)
	const [bedKey, setBedKey] = useState(knownBed(props.fitted)?.key)
	const [notes, setNotes] = useState("")
	const recordTest = useRecordFilamentTest()

	const nozzles = props.nozzles.filter((each) => !each.retired && fitsSide(each, position))
	const beds = props.beds.filter((each) => !each.retired)
	const nozzle = nozzles.find((each) => each.key === nozzleKey)
	const bed = beds.find((each) => each.key === bedKey)
	const problem = nozzle && testProblem(props.filament, nozzle, bed)

	const choosePosition = (chosen: NozzlePosition) => {
		setPosition(chosen)
		setNozzleKey(knownNozzle(props.fitted, chosen)?.key)
	}

	const record = (passed: boolean) => {
		if (!nozzle || !bed) return

		recordTest.mutate(
			{
				filamentKey: props.filament.key,
				position,
				nozzleKey: nozzle.key,
				bedKey: bed.key,
				passed,
				notes: notes.trim() || undefined,
			},
			{ onSuccess: props.onSaved },
		)
	}

	if (nozzles.length === 0 || beds.length === 0) {
		return (
			<div className="flex flex-col gap-3 border-t pt-4">
				<WhoPicker
					legend="Which nozzle"
					options={positionOptions}
					value={position}
					onChange={choosePosition}
				/>
				<p className="text-sm text-muted-foreground">
					{beds.length === 0
						? "No build plate is recorded yet. Claude adds it through MCP."
						: "No nozzle that fits this side is recorded yet. Claude adds it through MCP."}
				</p>
			</div>
		)
	}

	const blocked = recordTest.isPending || !nozzle || !bed || problem !== undefined

	return (
		<div className="flex max-w-xl flex-col gap-3 border-t pt-4">
			<WhoPicker
				legend="Which nozzle"
				options={positionOptions}
				value={position}
				onChange={choosePosition}
			/>
			<div className="grid gap-3 sm:grid-cols-2">
				<Field>
					<FieldLabel htmlFor={`${id}-nozzle`}>Nozzle</FieldLabel>
					<NativeSelect
						id={`${id}-nozzle`}
						className="w-full"
						value={nozzle?.key ?? ""}
						onChange={(event) => setNozzleKey(event.target.value || undefined)}
					>
						{!nozzle && <NativeSelectOption value="">Choose the nozzle</NativeSelectOption>}
						{nozzles.map((each) => (
							<NativeSelectOption key={each.key} value={each.key}>
								{each.name} ({nozzleFacts(each)})
							</NativeSelectOption>
						))}
					</NativeSelect>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${id}-bed`}>Build plate</FieldLabel>
					<NativeSelect
						id={`${id}-bed`}
						className="w-full"
						value={bed?.key ?? ""}
						onChange={(event) => setBedKey(event.target.value || undefined)}
					>
						{!bed && <NativeSelectOption value="">Choose the build plate</NativeSelectOption>}
						{beds.map((each) => (
							<NativeSelectOption key={each.key} value={each.key}>
								{each.name} ({each.bedType})
							</NativeSelectOption>
						))}
					</NativeSelect>
				</Field>
			</div>
			<Field>
				<FieldLabel htmlFor={`${id}-notes`}>Notes, if any</FieldLabel>
				<Textarea
					id={`${id}-notes`}
					autoComplete="off"
					className="min-h-11 rounded-md border-input"
					rows={1}
					value={notes}
					readOnly={recordTest.isPending}
					onChange={(event) => setNotes(event.target.value)}
				/>
			</Field>
			{problem && <p className="text-sm font-medium text-late">{problem}.</p>}
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" disabled={blocked} onClick={() => record(false)}>
					Failed
				</Button>
				<Button disabled={blocked} onClick={() => record(true)}>
					Passed
				</Button>
			</div>
			{recordTest.isError && <FieldError>The test was not saved. Try again.</FieldError>}
		</div>
	)
}
