import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ExternalLink } from "lucide-react"
import { type FormEvent, useId, useState } from "react"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { problemText } from "@/features/shared/problem-text"
import { Button, buttonVariants } from "@/features/shared/ui/button"
import { Field, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { whenWording } from "@/features/shopping/shopping-wording"
import type { ShoppingItem } from "@/models/shopping-item"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { useSettleShoppingItem } from "@/services/api/shopping/use-settle-shopping-item"
import { useUpdateShoppingItem } from "@/services/api/shopping/use-update-shopping-item"

interface ShoppingDetailProps {
	item: ShoppingItem
	wheres: ReadonlyArray<string>
	onClose: () => void
}

interface LineFieldProps {
	label: string
	value: string
	type?: "text" | "number" | "url"
	list?: string
	onChange: (value: string) => void
}

function LineField(props: LineFieldProps) {
	const id = useId()

	return (
		<Field>
			<FieldLabel htmlFor={id}>{props.label}</FieldLabel>
			<Input
				id={id}
				type={props.type ?? "text"}
				autoComplete="off"
				list={props.list}
				value={props.value}
				onChange={(event) => props.onChange(event.target.value)}
			/>
		</Field>
	)
}

const draftOf = (item: ShoppingItem) => ({
	name: item.name,
	count: String(item.count),
	reason: item.reason ?? "",
	where: item.where ?? "",
	link: item.link ?? "",
	designSlug: item.designSlug ?? "",
})

const orNull = (text: string) => (text.trim() === "" ? null : text.trim())

const noDesign = ""

export function ShoppingDetail(props: ShoppingDetailProps) {
	const designs = useSuspenseQuery(getDesignsQueryOptions())
	const [draft, setDraft] = useState(() => draftOf(props.item))
	const [price, setPrice] = useState("")
	const update = useUpdateShoppingItem()
	const settle = useSettleShoppingItem()
	const wheresId = useId()
	const priceId = useId()

	const change = (field: keyof typeof draft) => (value: string) =>
		setDraft((current) => ({ ...current, [field]: value }))

	const count = Number.parseInt(draft.count, 10)
	const complete = draft.name.trim() !== "" && Number.isFinite(count) && count > 0

	const save = (event: FormEvent) => {
		event.preventDefault()

		if (!complete) return

		update.mutate({
			id: props.item.id,
			changes: {
				name: draft.name.trim(),
				count,
				reason: orNull(draft.reason),
				...(draft.where.trim() === "" ? {} : { where: draft.where.trim() }),
				link: orNull(draft.link),
				designSlug: orNull(draft.designSlug),
			},
		})
	}

	const priceYen = Number.parseInt(price, 10)

	const markBought = () =>
		settle.mutate(
			{
				item: props.item,
				to: "bought",
				...(Number.isFinite(priceYen) && priceYen >= 0 ? { priceYen } : {}),
			},
			{ onSuccess: props.onClose },
		)

	const drop = () =>
		settle.mutate({ item: props.item, to: "dropped" }, { onSuccess: props.onClose })

	const busy = update.isPending || settle.isPending

	return (
		<DetailPanel
			label="Shopping item"
			title={
				<div className="min-w-0">
					<p className="truncate font-medium">{props.item.name}</p>
					<p className="truncate text-xs text-muted-foreground">
						Added by {props.item.addedBy} on {whenWording(props.item.createdAt, new Date())}
					</p>
					{props.item.workshopItemId && (
						<Link
							to="/tools"
							search={{ item: props.item.workshopItemId }}
							className="text-xs font-medium underline underline-offset-2"
						>
							A supply on Tools
						</Link>
					)}
				</div>
			}
			onClose={props.onClose}
		>
			<form className="flex flex-col gap-3 p-3" onSubmit={save}>
				<LineField label="What" value={draft.name} onChange={change("name")} />
				<div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3">
					<LineField label="Count" type="number" value={draft.count} onChange={change("count")} />
					<LineField label="Where" list={wheresId} value={draft.where} onChange={change("where")} />
				</div>
				<datalist id={wheresId}>
					{props.wheres.map((where) => (
						<option key={where} value={where} />
					))}
				</datalist>
				<LineField label="Why" value={draft.reason} onChange={change("reason")} />
				<div className="flex items-end gap-2">
					<div className="min-w-0 flex-1">
						<LineField label="Link" type="url" value={draft.link} onChange={change("link")} />
					</div>
					{props.item.link && (
						<a
							href={props.item.link}
							target="_blank"
							rel="noreferrer"
							aria-label="Open the link"
							className={buttonVariants({ variant: "outline", size: "icon-lg" })}
						>
							<ExternalLink aria-hidden />
						</a>
					)}
				</div>
				<Field>
					<FieldLabel>For design</FieldLabel>
					<NativeSelect
						aria-label="For design"
						value={draft.designSlug}
						onChange={(event) => change("designSlug")(event.target.value)}
					>
						<NativeSelectOption value={noDesign}>No design</NativeSelectOption>
						{designs.data.map((design) => (
							<NativeSelectOption key={design.slug} value={design.slug}>
								{design.name}
							</NativeSelectOption>
						))}
					</NativeSelect>
				</Field>
				<Button type="submit" variant="outline" disabled={!complete || busy}>
					Save
				</Button>
				{update.isError && (
					<p role="alert" className="text-sm text-destructive">
						{problemText("The change was not saved", update.error)}
					</p>
				)}
			</form>
			<section className="flex flex-col gap-3 border-t p-3">
				<Field>
					<FieldLabel htmlFor={priceId}>Price paid, optional</FieldLabel>
					<Input
						id={priceId}
						type="number"
						inputMode="numeric"
						min={0}
						placeholder="Yen, recorded as an expense"
						value={price}
						onChange={(event) => setPrice(event.target.value)}
					/>
				</Field>
				<div className="grid grid-cols-2 gap-2">
					<Button disabled={busy} onClick={markBought}>
						Mark bought
					</Button>
					<Button variant="outline" disabled={busy} onClick={drop}>
						Drop
					</Button>
				</div>
				{settle.isError && (
					<p role="alert" className="text-sm text-destructive">
						{problemText("The item did not change", settle.error)}
					</p>
				)}
			</section>
		</DetailPanel>
	)
}
