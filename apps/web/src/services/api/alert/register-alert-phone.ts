import { AlertPhone } from "@/models/alert"
import {
	type AlertsRegisterAlertPhoneBody,
	alertsRegisterAlertPhone,
} from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"

export const registerAlertPhone = async (subscription: AlertsRegisterAlertPhoneBody) => {
	const response = await alertsRegisterAlertPhone(subscription)

	if (response.status !== 200) {
		throw new UnexpectedResponse("RegisterAlertPhone", response.status, response.data)
	}

	return AlertPhone.fromApi(response.data)
}
