import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { type StudioJob, type StudioOrder, studioJobFromApi } from "@/models/studio-job"
import {
	studioDeleteStudioPresets,
	studioImportStudioPresets,
	studioSetStudioSlot,
} from "@/services/api/_generated/spooled"
import { studioKeys } from "./studio-keys"

const call = (order: StudioOrder) => {
	switch (order.kind) {
		case "presets-import":
			return studioImportStudioPresets()
		case "presets-delete":
			return studioDeleteStudioPresets({ names: [order.name] })
		case "slot-set":
			return studioSetStudioSlot(
				order.filament.kind === "preset"
					? { slot: order.slot, preset: order.filament.preset }
					: { slot: order.slot, spoolId: order.filament.spoolId },
			)
		default: {
			const _exhaustive: never = order

			return _exhaustive
		}
	}
}

export const startStudioJob = async (order: StudioOrder): Promise<StudioJob> =>
	studioJobFromApi(await call(order))

export const useStartStudioJob = createMutationHook<StudioJob, StudioOrder>({
	mutationFn: startStudioJob,
	invalidateKeys: () => [
		studioKeys.job(),
		studioKeys.slotWrites(),
		studioKeys.connection(),
		studioKeys.presetSync(),
	],
})
