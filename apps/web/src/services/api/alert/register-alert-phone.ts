import { AlertPhone } from "@/models/alert"
import {
	type AlertsRegisterAlertPhoneBody,
	alertsRegisterAlertPhone,
} from "@/services/api/_generated/spooled"

export const registerAlertPhone = async (subscription: AlertsRegisterAlertPhoneBody) => {
	const body = await alertsRegisterAlertPhone(subscription)

	return AlertPhone.fromApi(body)
}
