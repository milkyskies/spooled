import { useId, useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { answerProblem, effectLines } from "@/features/shelf/spool-purchase-wording"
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

export function CorrectPurchaseForm(props: CorrectPurchaseFormProps) {
	const id = useId()
	const spool = props.spool
	const [shop, setShop] = useState(spool.shop)
	const [purchasedOn, setPurchasedOn] = useState(spool.purchasedOn)
	const [price, setPrice] = useState(String(spool.priceYen))
	const [netGrams, setNetGrams] = useState(String(spool.netGrams))
	const [answer, setAnswer] = useState<PurchaseAnswer | undefined>()
	const preview = usePreviewSpoolPurchase()
	const correct = useCorrectSpoolPurchase()

	const priceYen = Number(price)
	const net = Number(netGrams)
	const valid =
		shop.trim() !== "" &&
		/^\d{4}-\d{2}-\d{2}$/.test(purchasedOn) &&
		price.trim() !== "" &&
		Number.isInteger(priceYen) &&
		priceYen >= 0 &&
		netGrams.trim() !== "" &&
		net > 0
	const pending = preview.isPending || correct.isPending

	const variables = {
		id: spool.id,
		replaces: factsOf(spool),
		shop: shop.trim(),
		purchasedOn,
		priceYen,
		netGrams: net,
	}

	const edit = (set: (value: string) => void) => (value: string) => {
		set(value)
		setAnswer(undefined)
	}

	const problem = answer && answerProblem(answer)

	return (
		<div className="flex flex-col gap-3 border-t pt-3">
			<div className="flex flex-col gap-3">
				<Field>
					<FieldLabel htmlFor={`${id}-price`}>Price (yen)</FieldLabel>
					<Input
						id={`${id}-price`}
						inputMode="numeric"
						autoComplete="off"
						value={price}
						readOnly={pending}
						onChange={(event) => edit(setPrice)(event.target.value)}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${id}-net`}>Net grams</FieldLabel>
					<Input
						id={`${id}-net`}
						inputMode="decimal"
						autoComplete="off"
						value={netGrams}
						readOnly={pending}
						onChange={(event) => edit(setNetGrams)(event.target.value)}
					/>
				</Field>
			</div>
			<Field>
				<FieldLabel htmlFor={`${id}-shop`}>Shop</FieldLabel>
				<Input
					id={`${id}-shop`}
					autoComplete="off"
					value={shop}
					readOnly={pending}
					onChange={(event) => edit(setShop)(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-date`}>Bought on</FieldLabel>
				<Input
					id={`${id}-date`}
					type="date"
					value={purchasedOn}
					readOnly={pending}
					onChange={(event) => edit(setPurchasedOn)(event.target.value)}
				/>
			</Field>
			{answer?.kind === "effect" && (
				<ul className="flex flex-col gap-1 text-sm">
					{effectLines(answer.effect).map((line) => (
						<li key={line}>{line}</li>
					))}
				</ul>
			)}
			{problem && <p className="text-sm font-medium text-late">{problem}</p>}
			{(preview.isError || correct.isError) && (
				<FieldError>The correction was not saved. Try again.</FieldError>
			)}
			{answer?.kind === "effect" ? (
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
					disabled={!valid || pending}
					onClick={() => preview.mutate(variables, { onSuccess: setAnswer })}
				>
					Show what changes
				</Button>
			)}
		</div>
	)
}
