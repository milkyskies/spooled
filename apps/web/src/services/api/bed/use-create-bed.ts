import { useMutation, useQueryClient } from "@tanstack/react-query"
import { partKey } from "@/lib/part-key"
import type { BedType } from "@/models/bed"
import { bedsCreateBed } from "@/services/api/_generated/spooled"
import { useInvalidateParts } from "@/services/api/fitted/use-invalidate-parts"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { getBedsQueryOptions } from "./get-beds-query-options"

export interface BedValues {
	readonly name: string
	readonly bedType: BedType
}

// onCreated runs even when the form has been closed meanwhile.
export const useCreateBed = (onCreated?: (key: string) => void) => {
	const queryClient = useQueryClient()
	const invalidate = useInvalidateParts()

	return useMutation({
		mutationFn: async (values: BedValues) => {
			// An assistant can have added a build plate since the list was read.
			const beds = await queryClient.fetchQuery({ ...getBedsQueryOptions(), staleTime: 0 })
			const key = partKey(
				values.name,
				"build-plate",
				beds.map((bed) => bed.key),
			)
			const response = await bedsCreateBed({ ...values, key })

			if (response.status !== 201) {
				throw new UnexpectedResponse("CreateBed", response.status, response.data)
			}

			return key
		},
		onSuccess: (key) => {
			onCreated?.(key)

			return invalidate()
		},
	})
}
