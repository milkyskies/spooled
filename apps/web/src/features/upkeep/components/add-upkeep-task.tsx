import { Plus } from "lucide-react"
import { useState } from "react"
import { TextField } from "@/features/shared/components/text-field"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { NativeSelect } from "@/features/shared/ui/native-select"
import type { UpkeepOwnerKind } from "@/models/upkeep"
import { useCreateUpkeepTask } from "@/services/api/upkeep/use-upkeep-changes"

interface Choice {
	readonly key: string
	readonly name: string
}

interface AddUpkeepTaskProps {
	nozzles: ReadonlyArray<Choice>
	beds: ReadonlyArray<Choice>
}

const ownerLabels: Record<UpkeepOwnerKind, string> = {
	printer: "The printer",
	nozzle: "A nozzle",
	bed: "A build plate",
}

const ownerKinds: ReadonlyArray<UpkeepOwnerKind> = ["printer", "nozzle", "bed"]

const asOwnerKind = (value: string): UpkeepOwnerKind =>
	ownerKinds.find((kind) => kind === value) ?? "printer"

export function AddUpkeepTask(props: AddUpkeepTaskProps) {
	const [open, setOpen] = useState(false)
	const [name, setName] = useState("")
	const [ownerKind, setOwnerKind] = useState<UpkeepOwnerKind>("printer")
	const [ownerKey, setOwnerKey] = useState("")
	const [hours, setHours] = useState("")
	const [source, setSource] = useState("")
	const create = useCreateUpkeepTask()
	const choices = ownerKind === "nozzle" ? props.nozzles : props.beds
	const intervalHours = Number(hours)
	const hasInterval = hours.trim() !== ""
	const intervalValid = !hasInterval || (Number.isInteger(intervalHours) && intervalHours >= 1)
	const ready =
		name.trim() !== "" &&
		intervalValid &&
		(!hasInterval || source.trim() !== "") &&
		(ownerKind === "printer" || ownerKey !== "")

	if (!open) {
		return (
			<Button variant="outline" className="w-fit" onClick={() => setOpen(true)}>
				<Plus aria-hidden />
				Add an upkeep task
			</Button>
		)
	}

	return (
		<form
			className="flex max-w-xl flex-col gap-3"
			onSubmit={(event) => {
				event.preventDefault()

				create.mutate(
					{
						name: name.trim(),
						ownerKind,
						nozzleKey: ownerKind === "nozzle" ? ownerKey : null,
						bedKey: ownerKind === "bed" ? ownerKey : null,
						intervalHours: hasInterval ? intervalHours : null,
						intervalSource: hasInterval ? source.trim() : null,
					},
					{ onSuccess: () => setOpen(false) },
				)
			}}
		>
			<TextField label="Task" value={name} disabled={create.isPending} onChange={setName} />
			<Field>
				<FieldLabel htmlFor="upkeep-owner">Belongs to</FieldLabel>
				<NativeSelect
					id="upkeep-owner"
					className="w-full"
					value={ownerKind}
					onChange={(event) => {
						setOwnerKind(asOwnerKind(event.target.value))
						setOwnerKey("")
					}}
				>
					{ownerKinds.map((kind) => (
						<option key={kind} value={kind}>
							{ownerLabels[kind]}
						</option>
					))}
				</NativeSelect>
			</Field>
			{ownerKind !== "printer" && (
				<Field>
					<FieldLabel htmlFor="upkeep-owner-key">
						{ownerKind === "nozzle" ? "Nozzle" : "Build plate"}
					</FieldLabel>
					<NativeSelect
						id="upkeep-owner-key"
						className="w-full"
						value={ownerKey}
						onChange={(event) => setOwnerKey(event.target.value)}
					>
						<option value="">Choose one</option>
						{choices.map((choice) => (
							<option key={choice.key} value={choice.key}>
								{choice.name}
							</option>
						))}
					</NativeSelect>
				</Field>
			)}
			<Field>
				<FieldLabel htmlFor="upkeep-hours">Interval in print hours, optional</FieldLabel>
				<Input
					id="upkeep-hours"
					inputMode="numeric"
					autoComplete="off"
					value={hours}
					onChange={(event) => setHours(event.target.value)}
				/>
			</Field>
			{hasInterval && (
				<TextField
					label="Where the interval comes from"
					value={source}
					disabled={create.isPending}
					onChange={setSource}
				/>
			)}
			{create.isError && (
				<p role="alert" className="text-sm text-destructive">
					{problemText("The task was not added", create.error)}
				</p>
			)}
			<div className="flex gap-2">
				<Button type="submit" disabled={!ready || create.isPending}>
					Add
				</Button>
				<Button type="button" variant="outline" onClick={() => setOpen(false)}>
					Close
				</Button>
			</div>
		</form>
	)
}
