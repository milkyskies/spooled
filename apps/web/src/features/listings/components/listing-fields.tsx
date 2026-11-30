import { useState } from "react"
import { CopyButton } from "@/features/listings/components/copy-button"
import { ListingField } from "@/features/listings/components/listing-field"
import { TagButton } from "@/features/listings/components/tag-button"
import { countCharacters, fillSizes, tagsOf } from "@/features/listings/listing-text"
import { countWording } from "@/features/listings/listing-wording"
import { Button } from "@/features/shared/ui/button"
import { formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Listing } from "@/models/listing"

interface ListingFieldsProps {
	listing: Listing
}

interface ShopTextProps {
	text: string | undefined
	className?: string
}

const orNull = (text: string) => (text.trim() === "" ? null : text.trim())

const characters = (count: number, limit: number | undefined) => ({
	text: countWording(count, limit, "character", "characters"),
	isPast: limit !== undefined && count > limit,
})

const characterCount = (text: string) => characters(countCharacters(text.trim()), undefined)

function ShopText(props: ShopTextProps) {
	return (
		<p
			lang="ja"
			className={cn(
				"whitespace-pre-wrap [line-break:strict] [word-break:auto-phrase] wrap-anywhere",
				props.className,
			)}
		>
			{props.text}
		</p>
	)
}

function LongText(props: ShopTextProps) {
	const [open, setOpen] = useState(false)
	const isLong = (props.text?.length ?? 0) > 160 || (props.text?.split("\n").length ?? 0) > 6

	return (
		<div className="flex flex-col items-start">
			<ShopText
				text={props.text}
				className={cn("text-sm leading-relaxed", isLong && !open && "line-clamp-6")}
			/>
			{isLong && (
				<Button
					variant="ghost"
					className="-ml-2 px-2 underline underline-offset-4"
					aria-expanded={open}
					onClick={() => setOpen(!open)}
				>
					{open ? "Show less" : "Show all of it"}
				</Button>
			)}
		</div>
	)
}

export function ListingFields(props: ListingFieldsProps) {
	const listing = props.listing
	const tagMax = listing.rules.tagMax?.limit

	return (
		<>
			<ListingField
				listing={listing}
				field="title"
				findingField="title"
				stored={listing.title ?? ""}
				copied={listing.filled.title}
				oneLine
				sizes={listing.sizes}
				describe={(text) =>
					characters(
						countCharacters(fillSizes(text.trim(), listing.sizes)),
						listing.rules.titleMax?.limit,
					)
				}
				changeOf={(text) => ({ title: orNull(text) })}
			>
				<ShopText text={listing.filled.title} className="text-lg leading-snug font-medium" />
			</ListingField>
			<ListingField
				listing={listing}
				field="description"
				findingField="description"
				stored={listing.description ?? ""}
				copied={listing.filled.description}
				sizes={listing.sizes}
				describe={(text) =>
					characters(
						countCharacters(fillSizes(text.trim(), listing.sizes)),
						listing.rules.descriptionMax?.limit,
					)
				}
				changeOf={(text) => ({ description: orNull(text) })}
			>
				<LongText text={listing.filled.description} />
			</ListingField>
			<ListingField
				listing={listing}
				field="tags"
				findingField="tags"
				stored={listing.tags.join("\n")}
				copied={listing.tags.length === 0 ? undefined : listing.tags.join(" ")}
				copyLabel="Copy all"
				hint="One tag on each line."
				describe={(text) => {
					const count = tagsOf(text).length

					return {
						text: countWording(count, tagMax, "tag", "tags"),
						isPast: tagMax !== undefined && count > tagMax,
					}
				}}
				changeOf={(text) => ({ tags: [...tagsOf(text)] })}
			>
				<ul className="flex flex-wrap gap-2">
					{listing.tags.map((tag) => (
						<li key={tag} className="max-w-full">
							<TagButton tag={tag} />
						</li>
					))}
				</ul>
			</ListingField>
			<ListingField
				listing={listing}
				field="category"
				stored={listing.category ?? ""}
				copied={listing.category}
				oneLine
				describe={characterCount}
				changeOf={(text) => ({ category: orNull(text) })}
			>
				<ShopText text={listing.category} />
			</ListingField>
			<ListingField
				listing={listing}
				field="material"
				stored={listing.material ?? ""}
				copied={listing.material}
				oneLine
				describe={characterCount}
				changeOf={(text) => ({ material: orNull(text) })}
			>
				<ShopText text={listing.material} />
			</ListingField>
			<ListingField
				listing={listing}
				field="colour"
				stored={listing.colour ?? ""}
				copied={listing.colour}
				oneLine
				describe={characterCount}
				changeOf={(text) => ({ colour: orNull(text) })}
			>
				<ShopText text={listing.colour} />
			</ListingField>
			<ListingField
				listing={listing}
				field="dispatchNote"
				stored={listing.dispatchNote ?? ""}
				copied={listing.dispatchNote}
				describe={characterCount}
				changeOf={(text) => ({ dispatchNote: orNull(text) })}
			>
				<ShopText text={listing.dispatchNote} />
			</ListingField>
			<section
				aria-label="Price"
				className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-dashed border-ticket-foreground/25 px-3 py-3"
			>
				<h2 className="font-heading text-lg font-semibold leading-tight">Price</h2>
				<p className="text-lg font-medium">{formatYen(listing.priceYen)}</p>
				<CopyButton
					className="ml-auto"
					label="Copy"
					name="Price"
					text={listing.priceYen.toString()}
				/>
			</section>
		</>
	)
}
