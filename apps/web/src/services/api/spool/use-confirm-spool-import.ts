import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { spoolsConfirmSpoolImport } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { SpoolFileRefused } from "./spool-file-refused"
import { spoolKeys } from "./spool-keys"

interface ConfirmSpoolImportVariables {
	readonly csv: string
	readonly skipLines: ReadonlyArray<number>
}

export const useConfirmSpoolImport = createMutationHook<number, ConfirmSpoolImportVariables>({
	mutationFn: async (variables) => {
		const response = await spoolsConfirmSpoolImport({
			csv: variables.csv,
			skipLines: [...variables.skipLines],
		})

		const status = response.status

		switch (status) {
			case 200:
				return response.data.added
			case 400:
				throw new SpoolFileRefused(response.data.reason)
			default:
				throw new UnexpectedResponse("ConfirmSpoolImport", status, response)
		}
	},
	invalidateKeys: () => [spoolKeys.all],
})
