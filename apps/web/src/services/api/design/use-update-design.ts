import { createOptimisticMutationHook } from "@/lib/query/create-optimistic-mutation-hook"
import { Design, type DesignStatus } from "@/models/design"
import { designsUpdateDesign } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { designKeys } from "./design-keys"

interface DesignChange {
	readonly status: DesignStatus
}

interface UpdateDesignVariables {
	readonly slug: string
	readonly change: DesignChange
}

const withChange = (
	designs: ReadonlyArray<Design> | undefined,
	slug: string,
	change: DesignChange,
) =>
	designs?.map((design) => (design.slug === slug ? new Design({ ...design, ...change }) : design))

export const useUpdateDesign = createOptimisticMutationHook<
	void,
	UpdateDesignVariables,
	unknown,
	ReadonlyArray<Design> | undefined
>({
	mutationFn: async (variables) => {
		const response = await designsUpdateDesign(variables.slug, variables.change)

		if (response.status !== 200) {
			throw new UnexpectedResponse("UpdateDesign", response.status, response.data)
		}
	},
	optimistic: {
		cancelQueries: [designKeys.list()],
		getCacheData: (client) => client.getQueryData<ReadonlyArray<Design>>(designKeys.list()),
		updateCache: (client, variables, current) => {
			client.setQueryData<ReadonlyArray<Design>>(designKeys.list(), (designs) =>
				withChange(designs, variables.slug, variables.change),
			)

			return current
		},
		rollbackCache: (client, saved, variables) => {
			const before = saved?.find((design) => design.slug === variables.slug)

			if (!before) return

			client.setQueryData<ReadonlyArray<Design>>(designKeys.list(), (designs) =>
				withChange(designs, variables.slug, { status: before.status }),
			)
		},
	},
	invalidateKeys: () => [designKeys.list()],
})
