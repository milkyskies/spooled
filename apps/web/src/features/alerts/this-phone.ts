import type { AlertPhone } from "@/models/alert"

export type ThisPhone =
	| { readonly kind: "unregistered" }
	| { readonly kind: "registered"; readonly phone: AlertPhone }
	| { readonly kind: "lost" }

export const thisPhone = (
	rememberedId: string | undefined,
	phones: ReadonlyArray<AlertPhone>,
): ThisPhone => {
	if (rememberedId === undefined) return { kind: "unregistered" }

	const phone = phones.find((one) => one.id === rememberedId)

	return phone ? { kind: "registered", phone } : { kind: "lost" }
}
