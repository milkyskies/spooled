import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { alertsSendTestAlert } from "@/services/api/_generated/spooled"
import { alertKeys } from "./alert-keys"

export const sendTestAlert = async (phoneId: string) => {
	await alertsSendTestAlert(phoneId)
}

export const useSendTestAlert = createMutationHook<void, string>({
	mutationFn: sendTestAlert,
	invalidateKeys: () => [alertKeys.overview()],
})
