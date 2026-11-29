import { useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { apiKeyStore } from "@/services/api/api-key"

interface KeyPromptProps {
	refused: boolean
}

export function KeyPrompt(props: KeyPromptProps) {
	const queryClient = useQueryClient()
	const [key, setKey] = useState("")

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()

		const trimmed = key.trim()

		if (!trimmed) return

		queryClient.clear()
		apiKeyStore.save(trimmed)
	}

	return (
		<main className="flex min-h-dvh items-center justify-center px-4 py-[max(1.5rem,env(safe-area-inset-top))]">
			<form onSubmit={handleSubmit} className="flex w-full max-w-md flex-col gap-5">
				<h1 className="font-heading text-5xl font-bold uppercase leading-none">spooled</h1>
				<Field data-invalid={props.refused || undefined}>
					<FieldLabel htmlFor="api-key">API key</FieldLabel>
					<Input
						id="api-key"
						name="api-key"
						type="password"
						autoComplete="off"
						spellCheck={false}
						value={key}
						onChange={(event) => setKey(event.target.value)}
						aria-invalid={props.refused || undefined}
						autoFocus
					/>
					{props.refused ? (
						<FieldError>The API refused that key. Paste a current one.</FieldError>
					) : (
						<FieldDescription>
							Make one on the server with{" "}
							<code className="whitespace-nowrap">pnpm --filter @spooled/api key:create web</code>.
							It stays in this browser.
						</FieldDescription>
					)}
				</Field>
				<Button type="submit" disabled={!key.trim()}>
					Open the board
				</Button>
			</form>
		</main>
	)
}
