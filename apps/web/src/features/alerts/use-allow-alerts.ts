import { useMutation, useQueryClient } from "@tanstack/react-query"
import { phoneLabel } from "@/features/alerts/phone-label"
import { subscribeThisBrowser } from "@/features/alerts/push-subscription"
import { rememberedPhone } from "@/features/alerts/remembered-phone"
import { alertKeys } from "@/services/api/alert/alert-keys"
import { registerAlertPhone } from "@/services/api/alert/register-alert-phone"
import { sendTestAlert } from "@/services/api/alert/use-send-test-alert"

// Subscribes this browser, registers it and sends it a test alert.
export const useAllowAlerts = () => {
	const queryClient = useQueryClient()
	const refresh = () => queryClient.invalidateQueries({ queryKey: alertKeys.overview() })

	return useMutation({
		mutationFn: async (publicKey: string) => {
			const subscribed = await subscribeThisBrowser(publicKey)

			if (subscribed.kind !== "subscribed") return subscribed.kind

			const { endpoint, keys } = subscribed
			const phone = await registerAlertPhone({
				endpoint,
				keys,
				label: phoneLabel(navigator.userAgent),
			})

			// The list must hold the phone before it is remembered, or the app would call it lost.
			await refresh()
			rememberedPhone.remember(phone.id)
			await sendTestAlert(phone.id)

			return "allowed" as const
		},
		onSettled: refresh,
	})
}
