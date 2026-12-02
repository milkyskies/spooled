import { format, parseISO } from "date-fns"

// The code holds a plain address and never the access key, so a phone that scans it meets the key screen first, as for any page.
export const spoolAddress = (origin: string, spoolId: string) => `${origin}/spools/${spoolId}`

export const purchaseMonth = (purchasedOn: string) => format(parseISO(purchasedOn), "MMM yyyy")

export const labelShopLine = (shop: string, purchasedOn: string) =>
	`${shop}, ${purchaseMonth(purchasedOn)}`

// A code printed smaller than this does not scan reliably on a phone camera.
export const labelCodeMillimetres = 22
