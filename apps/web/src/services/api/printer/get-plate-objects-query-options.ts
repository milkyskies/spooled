import { queryOptions } from "@tanstack/react-query"
import { plateObjectsFromApi } from "@/models/plate-objects"
import { printerGetPlateObjects } from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

export const getPlateObjectsQueryOptions = () =>
	queryOptions({
		queryKey: printerKeys.objects(),
		queryFn: async () => plateObjectsFromApi(await printerGetPlateObjects()),
		// The skipped marks follow the printer's report, which changes while a skip waits.
		refetchInterval: 1000 * 5,
	})
