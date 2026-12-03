import { queryOptions } from "@tanstack/react-query"
import { plateClearanceFromApi } from "@/models/plate-clearance"
import { printerGetPlateClearance } from "@/services/api/_generated/spooled"
import { printerKeys } from "./printer-keys"

export const getPlateClearanceQueryOptions = () =>
	queryOptions({
		queryKey: printerKeys.plate(),
		queryFn: async () => {
			const body = await printerGetPlateClearance()

			return plateClearanceFromApi(body)
		},
		// A print that starts or ends changes the state on the server, so the card asks as often as it asks for the printer.
		refetchInterval: 1000 * 5,
	})
