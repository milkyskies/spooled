import { alertsRemoveAlertPhone } from "@/services/api/_generated/spooled"

export const removeAlertPhone = async (phoneId: string) => {
	await alertsRemoveAlertPhone(phoneId)
}
