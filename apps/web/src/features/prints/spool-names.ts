import type { EditNames } from "@/features/prints/edit-wording"
import { nameOfPart } from "@/features/shared/print-wording"
import { formatGrams } from "@/lib/format"
import type { Bed } from "@/models/bed"
import type { Filament } from "@/models/filament"
import type { Nozzle } from "@/models/nozzle"
import type { PrintJob } from "@/models/print-job"
import type { PrinterSlot } from "@/models/printer-slot"
import type { Product } from "@/models/product"
import type { Spool } from "@/models/spool"

interface NameSources {
	readonly job: Pick<PrintJob, "spools">
	readonly spools: ReadonlyArray<Pick<Spool, "id" | "filamentKey">>
	readonly filaments: ReadonlyArray<Pick<Filament, "key" | "name">>
	readonly products: ReadonlyArray<Pick<Product, "sku" | "title">>
	readonly nozzles: ReadonlyArray<Pick<Nozzle, "key" | "name">>
	readonly beds: ReadonlyArray<Pick<Bed, "key" | "name">>
}

export const namesFor = (sources: NameSources): EditNames => ({
	spool: (spoolId) => {
		const filamentKey =
			sources.spools.find((spool) => spool.id === spoolId)?.filamentKey ??
			// A deleted spool that the print still names.
			sources.job.spools.find((spool) => spool.spoolId === spoolId)?.filamentKey

		return nameOfPart(sources.filaments, filamentKey) ?? "A deleted spool"
	},
	product: (sku) => sources.products.find((product) => product.sku === sku)?.title ?? sku,
	nozzles: sources.nozzles,
	beds: sources.beds,
})

// Two spools of one filament differ by their slot or by what is left on them.
export const spoolChoiceText = (
	spool: Pick<Spool, "id" | "remainingGrams">,
	names: Pick<EditNames, "spool">,
	slots: ReadonlyArray<Pick<PrinterSlot, "slot" | "spoolId">>,
) => {
	const slot = slots.find((entry) => entry.spoolId === spool.id)

	return [
		names.spool(spool.id),
		slot && `slot ${slot.slot}`,
		`${formatGrams(spool.remainingGrams)} left`,
	]
		.filter((part) => part !== undefined)
		.join(", ")
}
