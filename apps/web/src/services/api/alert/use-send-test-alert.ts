import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { alertsSendTestAlert } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { alertKeys } from "./alert-keys"

export const sendTestAlert = async (phoneId: string) => {
	const response = await alertsSendTestAlert(phoneId)

	if (response.status !== 204) {
		throw new UnexpectedResponse("SendTestAlert", response.status, response.data)
	}
}

export const useSendTestAlert = createMutationHook<void, string>({
	mutationFn: sendTestAlert,
	invalidateKeys: () => [alertKeys.overview()],
})
