import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { SpoolImportPreview } from "@/models/spool-import"
import { spoolsPreviewSpoolImport } from "@/services/api/_generated/spooled"

export const usePreviewSpoolImport = createMutationHook<SpoolImportPreview, string>({
	mutationFn: async (csv) => SpoolImportPreview.fromApi(await spoolsPreviewSpoolImport({ csv })),
})
