import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { SpoolImportPreview } from "@/models/spool-import"
import { spoolsPreviewSpoolImport } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { SpoolFileRefused } from "./spool-file-refused"

export const usePreviewSpoolImport = createMutationHook<SpoolImportPreview, string>({
	mutationFn: async (csv) => {
		const response = await spoolsPreviewSpoolImport({ csv })

		const status = response.status

		switch (status) {
			case 200:
				return SpoolImportPreview.fromApi(response.data)
			case 400:
				throw new SpoolFileRefused(response.data.reason)
			default:
				throw new UnexpectedResponse("PreviewSpoolImport", status, response)
		}
	},
})
