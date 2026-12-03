import { useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { Sheet } from "@/features/shared/components/sheet"
import { StudioButton } from "@/features/shared/components/studio-button"
import { doneWords, notConnected, pendingWords } from "@/features/shared/studio-wording"
import { Button } from "@/features/shared/ui/button"
import { useStudio } from "@/features/shared/use-studio"

const importTarget = { kind: "presets-import" } as const

export function StudioPresetsPanel() {
	const studio = useStudio()
	const [removing, setRemoving] = useState<string | undefined>(undefined)

	const connection = studio.connection
	const leftOver = connection?.kind === "connected" ? connection.presets.leftOver : []
	const removed =
		studio.job?.kind === "presets-delete" && studio.job.state === "confirmed"
			? doneWords(studio.job)
			: undefined

	const remove = (name: string) => {
		setRemoving(undefined)
		studio.run({ kind: "presets-delete", name })
	}

	return (
		<Panel title="Bambu Studio presets">
			{connection?.kind === "not-connected" && (
				<p className="text-sm text-muted-foreground">{notConnected}</p>
			)}
			{connection?.kind === "unreadable" && (
				<div role="alert" className="flex flex-col gap-1 text-sm text-late">
					<p className="font-medium">{connection.failure.message}</p>
					{connection.failure.fix !== undefined && <p>{connection.failure.fix}</p>}
				</div>
			)}
			<StudioButton
				variant="default"
				label="Sync presets to Studio"
				pendingLabel={pendingWords(importTarget)}
				state={studio.stateOf(importTarget)}
				onPress={() => studio.run(importTarget)}
				onRetry={studio.retry}
			/>
			{removed !== undefined && (
				<p role="status" className="text-sm text-muted-foreground">
					{removed}
				</p>
			)}
			{leftOver.length > 0 && (
				<section aria-label="Left-over presets" className="flex flex-col gap-3">
					<p className="text-sm text-muted-foreground">
						Studio still holds these presets, and spooled no longer lists them.
					</p>
					<ul className="flex flex-col gap-4">
						{leftOver.map((name) => {
							const target = { kind: "presets-delete", name } as const

							return (
								<li key={name} className="flex flex-col gap-2 tile p-3">
									<span className="text-sm break-words">{name}</span>
									<StudioButton
										variant="destructive"
										label="Remove"
										pendingLabel={pendingWords(target)}
										state={studio.stateOf(target)}
										onPress={() => setRemoving(name)}
										onRetry={studio.retry}
									/>
								</li>
							)
						})}
					</ul>
				</section>
			)}
			{removing !== undefined && (
				<Sheet label="Remove preset">
					<p className="text-base">
						Remove <span className="font-medium break-words">{removing}</span> from Bambu Studio?
					</p>
					<Button
						variant="destructive"
						className="h-14 w-full text-base whitespace-normal"
						onClick={() => remove(removing)}
					>
						Remove from Studio
					</Button>
					<Button className="h-14 w-full text-base" onClick={() => setRemoving(undefined)}>
						Keep it
					</Button>
				</Sheet>
			)}
		</Panel>
	)
}
