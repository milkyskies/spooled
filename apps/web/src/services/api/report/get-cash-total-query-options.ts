import { queryOptions } from "@tanstack/react-query"
import { CashTotal } from "@/models/cash-total"
import { reportsGetCashTotal } from "@/services/api/_generated/spooled"
import { reportKeys } from "./report-keys"

export const getCashTotalQueryOptions = () =>
	queryOptions({
		queryKey: reportKeys.cash(),
		queryFn: async () => {
			const response = await reportsGetCashTotal()

			return CashTotal.fromApi(response.data)
		},
	})
