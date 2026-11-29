import type { ReactNode } from "react"
import { KeyPrompt } from "@/features/access/components/key-prompt"
import { useApiKey } from "@/features/access/use-api-key"

interface ApiKeyGateProps {
	children: ReactNode
}

export function ApiKeyGate(props: ApiKeyGateProps) {
	const apiKey = useApiKey()

	switch (apiKey.kind) {
		case "missing":
			return <KeyPrompt refused={false} />
		case "refused":
			return <KeyPrompt refused />
		case "present":
			return <>{props.children}</>
		default: {
			const exhaustive: never = apiKey

			return exhaustive
		}
	}
}
