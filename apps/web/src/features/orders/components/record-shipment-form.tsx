import { useId, useState } from "react"
import { methodLabels } from "@/features/orders/order-wording"
import { ChoiceField } from "@/features/shared/components/choice-field"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { todayIso } from "@/lib/format"
import type { Order, ShipmentMethod } from "@/models/order"
import { useRecordShipment } from "@/services/api/order/use-record-shipment"

interface RecordShipmentFormProps {
	order: Order
	onDone: () => void
}

const methods: ReadonlyArray<ShipmentMethod> = [
	"yu_packet",
	"click_post",
	"nekopos",
	"yu_pack",
	"other",
]

const wholeYen = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : undefined)

export function RecordShipmentForm(props: RecordShipmentFormProps) {
	const id = useId()
	const record = useRecordShipment()
	const [method, setMethod] = useState<ShipmentMethod | undefined>(undefined)
	const [postage, setPostage] = useState("")
	const [shippedOn, setShippedOn] = useState(todayIso())
	const [tracking, setTracking] = useState("")

	const postageYen = wholeYen(postage)
	const ready = method !== undefined && postageYen !== undefined && shippedOn !== ""

	const save = () => {
		if (!ready || record.isPending) return

		record.mutate(
			{
				orderId: props.order.id,
				shipment: {
					method,
					postageYen,
					shippedOn,
					trackingNumber: tracking.trim() === "" ? null : tracking.trim(),
				},
			},
			{ onSuccess: props.onDone },
		)
	}

	return (
		<form
			className="flex flex-col gap-3"
			onSubmit={(event) => {
				event.preventDefault()
				save()
			}}
		>
			<ChoiceField
				label="Method"
				choices={methods.map((value) => ({ value, label: methodLabels[value] }))}
				value={method}
				disabled={record.isPending}
				onChange={setMethod}
			/>
			<div className="grid grid-cols-2 gap-3">
				<Field>
					<FieldLabel htmlFor={`${id}-postage`}>Postage (yen)</FieldLabel>
					<Input
						id={`${id}-postage`}
						inputMode="numeric"
						autoComplete="off"
						value={postage}
						readOnly={record.isPending}
						onChange={(event) => setPostage(event.target.value)}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${id}-date`}>Shipped on</FieldLabel>
					<Input
						id={`${id}-date`}
						type="date"
						value={shippedOn}
						readOnly={record.isPending}
						onChange={(event) => setShippedOn(event.target.value)}
					/>
				</Field>
			</div>
			<Field>
				<FieldLabel htmlFor={`${id}-tracking`}>Tracking number (optional)</FieldLabel>
				<Input
					id={`${id}-tracking`}
					autoComplete="off"
					value={tracking}
					readOnly={record.isPending}
					onChange={(event) => setTracking(event.target.value)}
				/>
			</Field>
			{record.isError && (
				<FieldError>{problemText("The shipment was not saved", record.error)}</FieldError>
			)}
			<div className="flex flex-wrap gap-2">
				<Button type="submit" disabled={!ready || record.isPending}>
					Save shipment
				</Button>
				<Button type="button" variant="ghost" onClick={props.onDone}>
					Cancel
				</Button>
			</div>
		</form>
	)
}
