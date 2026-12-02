import { useSuspenseQueries } from "@tanstack/react-query"
import type { PrintJob } from "@/models/print-job"
import { getBedsQueryOptions } from "@/services/api/bed/get-beds-query-options"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getNozzlesQueryOptions } from "@/services/api/nozzle/get-nozzles-query-options"
import { getProductsQueryOptions } from "@/services/api/product/get-products-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"
import { namesFor } from "./spool-names"

export const usePrintNames = (job: PrintJob) => {
	const [filaments, products, nozzles, beds, spools] = useSuspenseQueries({
		queries: [
			getFilamentsQueryOptions(),
			getProductsQueryOptions(),
			getNozzlesQueryOptions(),
			getBedsQueryOptions(),
			getSpoolsQueryOptions(),
		],
	})

	return namesFor({
		job,
		spools: spools.data,
		filaments: filaments.data,
		products: products.data,
		nozzles: nozzles.data,
		beds: beds.data,
	})
}
