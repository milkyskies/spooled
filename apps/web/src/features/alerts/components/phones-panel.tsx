import { useState } from "react"
import { useRememberedPhone } from "@/features/alerts/remembered-phone"
import { useRemovePhone } from "@/features/alerts/use-remove-phone"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { formatDate, japanDay } from "@/lib/format"
import type { AlertPhone } from "@/models/alert"

interface PhonesPanelProps {
	phones: ReadonlyArray<AlertPhone>
}

interface PhoneRowProps {
	phone: AlertPhone
	isThisOne: boolean
}

function PhoneRow(props: PhoneRowProps) {
	const [confirming, setConfirming] = useState(false)
	const remove = useRemovePhone()
	const added = `Added ${formatDate(japanDay(props.phone.createdAt))}`

	return (
		<li className="border-b py-1">
			<div className="flex flex-wrap items-center justify-between gap-x-3">
				<div className="min-w-0 py-1 text-sm">
					<p className="wrap-anywhere">{props.phone.label}</p>
					<p className="text-xs text-muted-foreground">
						{props.isThisOne ? `${added}. This one.` : added}
					</p>
				</div>
				{confirming ? (
					<div className="flex gap-2">
						<Button
							variant="destructive"
							disabled={remove.isPending}
							onClick={() => remove.mutate(props.phone.id)}
						>
							Remove it
						</Button>
						<Button variant="ghost" onClick={() => setConfirming(false)}>
							Keep
						</Button>
					</div>
				) : (
					<Button
						variant="ghost"
						className="text-muted-foreground"
						aria-label={`Remove ${props.phone.label}`}
						onClick={() => setConfirming(true)}
					>
						Remove
					</Button>
				)}
			</div>
			{remove.isError && (
				<p role="alert" className="pb-1 text-sm font-medium text-late">
					{problemText("The phone was not removed", remove.error)}
				</p>
			)}
		</li>
	)
}

export function PhonesPanel(props: PhonesPanelProps) {
	const rememberedId = useRememberedPhone()

	return (
		<Panel title="Phones" aside={props.phones.length > 0 && props.phones.length}>
			{props.phones.length === 0 ? (
				<p className="text-sm text-muted-foreground">No phone receives alerts.</p>
			) : (
				<ul>
					{props.phones.map((phone) => (
						<PhoneRow key={phone.id} phone={phone} isThisOne={phone.id === rememberedId} />
					))}
				</ul>
			)}
		</Panel>
	)
}
