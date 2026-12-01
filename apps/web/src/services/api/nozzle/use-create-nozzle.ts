import { useMutation, useQueryClient } from "@tanstack/react-query"
import { partKey } from "@/lib/part-key"
import type { NozzleFits, NozzleFlow } from "@/models/nozzle"
import {
	type NozzlesCreateNozzleBody,
	nozzlesCreateNozzle,
} from "@/services/api/_generated/spooled"
import { useInvalidateParts } from "@/services/api/fitted/use-invalidate-parts"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { getNozzlesQueryOptions } from "./get-nozzles-query-options"

export interface NozzleValues {
	readonly name: string
	readonly diameterMm: NozzlesCreateNozzleBody["diameterMm"]
	readonly flow: NozzleFlow
	readonly material: string
	readonly fits: NozzleFits
}

// onCreated runs even when the form has been closed meanwhile.
export const useCreateNozzle = (onCreated?: (key: string) => void) => {
	const queryClient = useQueryClient()
	const invalidate = useInvalidateParts()

	return useMutation({
		mutationFn: async (values: NozzleValues) => {
			// An assistant can have added a nozzle since the list was read.
			const nozzles = await queryClient.fetchQuery({ ...getNozzlesQueryOptions(), staleTime: 0 })
			const key = partKey(
				values.name,
				"nozzle",
				nozzles.map((nozzle) => nozzle.key),
			)
			const response = await nozzlesCreateNozzle({ ...values, key })

			if (response.status !== 201) {
				throw new UnexpectedResponse("CreateNozzle", response.status, response.data)
			}

			return key
		},
		onSuccess: (key) => {
			onCreated?.(key)

			return invalidate()
		},
	})
}
