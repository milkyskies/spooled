import { useId, useState } from "react"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import {
	changesOf,
	draftOf,
	isValid,
	type PurchaseDraft,
	rebase,
} from "@/features/shelf/purchase-draft"
import { answerProblem, effectLines, factsText } from "@/features/shelf/spool-purchase-wording"
import type { Spool } from "@/models/spool"
import type { PurchaseAnswer, PurchaseFacts } from "@/models/spool-purchase"
import { useCorrectSpoolPurchase } from "@/services/api/spool/use-correct-spool-purchase"
import { usePreviewSpoolPurchase } from "@/services/api/spool/use-preview-spool-purchase"

interface CorrectPurchaseFormProps {
	spool: Spool
	onSaved: () => void
}

const factsOf = (spool: Spool): PurchaseFacts => ({
	shop: spool.shop,
	purchasedOn: spool.purchasedOn,
	priceYen: spool.priceYen,
	netGrams: spool.netGrams,
})

const sameFacts = (one: PurchaseFacts, other: PurchaseFacts) =>
	one.shop === other.shop &&
	one.purchasedOn === other.purchasedOn &&
	one.priceYen === other.priceYen &&
	one.netGrams === other.netGrams

export function CorrectPurchaseForm(props: CorrectPurchaseFormProps) {
	const id = useId()
	// The version the form starts from, which a save names as the one it replaces. A refetch must not move it, because the owner would overwrite values they never saw.
	const [seen, setSeen] = useState(() => factsOf(props.spool))
	const [draft, setDraft] = useState(() => draftOf(seen))
	const [answer, setAnswer] = useState<PurchaseAnswer | undefined>()
	const preview = usePreviewSpoolPurchase()
	const correct = useCorrectSpoolPurchase()

	const latest = answer?.kind === "changed" ? answer.current : factsOf(props.spool)
	const stale = !sameFacts(latest, seen)
	const changes = changesOf(seen, draft)
	const pending = preview.isPending || correct.isPending

	const edit = (field: keyof PurchaseDraft) => (value: string) => {
		setDraft((typed) => ({ ...typed, [field]: value }))
		setAnswer(undefined)
	}

	const reload = () => {
		setDraft((typed) => rebase(typed, seen, latest))
		setSeen(latest)
		setAnswer(undefined)
	}

	const variables = { id: props.spool.id, replaces: seen, ...changes }
	const problem = answer && answerProblem(answer)

	return (
		<div className="flex flex-col gap-3 border-t pt-3">
			<Field>
				<FieldLabel htmlFor={`${id}-price`}>Price (yen)</FieldLabel>
				<Input
					id={`${id}-price`}
					inputMode="numeric"
					autoComplete="off"
					value={draft.priceYen}
					readOnly={pending}
					onChange={(event) => edit("priceYen")(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-net`}>Net grams</FieldLabel>
				<Input
					id={`${id}-net`}
					inputMode="decimal"
					autoComplete="off"
					value={draft.netGrams}
					readOnly={pending}
					onChange={(event) => edit("netGrams")(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-shop`}>Shop</FieldLabel>
				<Input
					id={`${id}-shop`}
					autoComplete="off"
					value={draft.shop}
					readOnly={pending}
					onChange={(event) => edit("shop")(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-date`}>Bought on</FieldLabel>
				<Input
					id={`${id}-date`}
					type="date"
					value={draft.purchasedOn}
					readOnly={pending}
					onChange={(event) => edit("purchasedOn")(event.target.value)}
				/>
			</Field>
			{stale && (
				<div role="alert" className="flex flex-col items-start gap-2 tile p-3 text-sm">
					<p className="font-medium text-late">This spool changed since you opened it.</p>
					<p>
						It now reads {factsText(latest)}. Reload to take the newer values. What you typed stays.
					</p>
					<Button variant="outline" disabled={pending} onClick={reload}>
						Reload
					</Button>
				</div>
			)}
			{!stale && answer?.kind === "effect" && (
				<ul className="flex flex-col gap-1 text-sm">
					{effectLines(answer.effect).map((line) => (
						<li key={line}>{line}</li>
					))}
				</ul>
			)}
			{!stale && problem && <p className="text-sm font-medium text-late">{problem}</p>}
			{(preview.isError || correct.isError) && (
				<FieldError>
					{problemText("The correction was not saved", correct.error ?? preview.error)}
				</FieldError>
			)}
			{!stale && answer?.kind === "effect" ? (
				<Button
					disabled={pending}
					onClick={() =>
						correct.mutate(variables, {
							onSuccess: (saved) => {
								if (saved.kind === "effect") props.onSaved()
								else setAnswer(saved)
							},
						})
					}
				>
					Save correction
				</Button>
			) : (
				<Button
					disabled={!isValid(draft) || changes === undefined || stale || pending}
					onClick={() => preview.mutate(variables, { onSuccess: setAnswer })}
				>
					Show what changes
				</Button>
			)}
		</div>
	)
}
