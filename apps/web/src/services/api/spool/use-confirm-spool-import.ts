import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { spoolsConfirmSpoolImport } from "@/services/api/_generated/spooled"
import { spoolKeys } from "./spool-keys"

interface ConfirmSpoolImportVariables {
	readonly csv: string
	readonly skipLines: ReadonlyArray<number>
}

export const useConfirmSpoolImport = createMutationHook<number, ConfirmSpoolImportVariables>({
	mutationFn: async (variables) => {
		const result = await spoolsConfirmSpoolImport({
			csv: variables.csv,
			skipLines: [...variables.skipLines],
		})

		return result.added
	},
	invalidateKeys: () => [spoolKeys.all],
})
