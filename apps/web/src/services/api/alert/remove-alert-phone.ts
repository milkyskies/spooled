import { alertsRemoveAlertPhone } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"

export const removeAlertPhone = async (phoneId: string) => {
	const response = await alertsRemoveAlertPhone(phoneId)

	if (response.status !== 204) {
		throw new UnexpectedResponse("RemoveAlertPhone", response.status, response.data)
	}
}
