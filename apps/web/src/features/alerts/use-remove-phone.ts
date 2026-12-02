import { useMutation, useQueryClient } from "@tanstack/react-query"
import { unsubscribeThisBrowser } from "@/features/alerts/push-subscription"
import { rememberedPhone } from "@/features/alerts/remembered-phone"
import { alertKeys } from "@/services/api/alert/alert-keys"
import { removeAlertPhone } from "@/services/api/alert/remove-alert-phone"

export const useRemovePhone = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (phoneId: string) => {
			await removeAlertPhone(phoneId)

			if (rememberedPhone.read() !== phoneId) return

			// The owner removed this phone, so it is not lost.
			rememberedPhone.forget()
			await unsubscribeThisBrowser()
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey: alertKeys.overview() }),
	})
}
