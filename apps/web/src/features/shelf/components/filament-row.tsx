import { useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { EditProductLine } from "@/features/shelf/components/edit-product-line"
import { RecordTestForm } from "@/features/shelf/components/record-test-form"
import { basisText, type SetupCheck, setupChecks } from "@/features/shelf/filament-checks"
import { nozzleSettingText } from "@/features/shelf/filament-settings"
import { formatDateOf } from "@/lib/format"
import { swatchBackground } from "@/lib/swatch-background"
import { cn } from "@/lib/utils"
import type { Bed } from "@/models/bed"
import type { Filament, FilamentLimits } from "@/models/filament"
import type { Fitted } from "@/models/fitted"
import type { Nozzle } from "@/models/nozzle"

interface FilamentRowProps {
	filament: Filament
	fitted: Fitted
	nozzles: ReadonlyArray<Nozzle>
	beds: ReadonlyArray<Bed>
}

interface LimitsProps {
	limits: FilamentLimits | undefined
}

function Limits(props: LimitsProps) {
	const limits = props.limits

	if (!limits) {
		return (
			<div className="min-w-0">
				<p className="font-medium text-late">No limits</p>
				<p className="text-xs text-muted-foreground">
					Nothing says what is safe for this filament. Claude sets its limits through MCP.
				</p>
			</div>
		)
	}

	return (
		<div className="min-w-0 text-sm wrap-anywhere">
			<p>
				Nozzle {limits.nozzleMinC} to {limits.nozzleMaxC} °C
			</p>
			<p>
				Bed {limits.bedMinC} to {limits.bedMaxC} °C
			</p>
			<p>
				{limits.maxFlowMm3PerS === undefined
					? "Flow limit not known"
					: `Flow up to ${limits.maxFlowMm3PerS} mm³/s`}
			</p>
			<p className="mt-1 text-xs text-muted-foreground">
				{basisText(limits)} {limits.source}
			</p>
		</div>
	)
}

interface CheckLineProps {
	check: SetupCheck
}

const stateText = (state: SetupCheck["state"]) => {
	switch (state.kind) {
		case "passed":
			return `Test passed ${formatDateOf(state.test.testedAt)}`
		case "failed":
			return `Test failed ${formatDateOf(state.test.testedAt)}`
		case "outdated":
			return `Settings changed since the test of ${formatDateOf(state.test.testedAt)}`
		case "untested":
			return "Not tested"
		case "impossible":
			return state.problem
		case "unknown":
			return "What is fitted not known"
		default: {
			const _exhaustive: never = state

			return _exhaustive
		}
	}
}

function CheckLine(props: CheckLineProps) {
	const { label, setup, state } = props.check
	const notes = "test" in state ? state.test.notes : undefined

	return (
		<li className="min-w-0 text-sm wrap-anywhere">
			<p
				className={cn(
					"font-medium",
					state.kind === "passed" && "text-live",
					(state.kind === "failed" || state.kind === "outdated" || state.kind === "untested") &&
						"text-late",
					(state.kind === "unknown" || state.kind === "impossible") &&
						"font-normal text-muted-foreground",
				)}
			>
				{stateText(state)}
			</p>
			<p className="text-xs text-muted-foreground">{setup ? `${label}: ${setup}` : label}</p>
			{notes && <p className="text-xs whitespace-pre-wrap">{notes}</p>}
		</li>
	)
}

export function FilamentRow(props: FilamentRowProps) {
	const { filament } = props
	const [recording, setRecording] = useState(false)

	return (
		<li className="flex flex-col gap-4 p-4">
			<div className="grid gap-x-6 gap-y-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]">
				<div className="flex min-w-0 gap-3">
					<div
						aria-hidden
						className="size-11 shrink-0 rounded-sm border border-foreground/20"
						style={{
							background: swatchBackground(filament.colourHex, filament.speckleColourHex),
						}}
					/>
					<div className="min-w-0 wrap-anywhere">
						<h3 className="type-heading">{filament.name}</h3>
						<p className="text-sm text-muted-foreground">
							{filament.brand}, Studio {filament.studioId}
						</p>
						<EditProductLine filament={filament} />
						<ul className="mt-1 text-xs leading-snug text-muted-foreground">
							{filament.nozzleSettings.map((setting) => (
								<li key={setting.diameterMm}>{nozzleSettingText(setting)}</li>
							))}
						</ul>
					</div>
				</div>
				<Limits limits={filament.limits} />
				<ul className="flex flex-col gap-2">
					{setupChecks(filament, props.fitted).map((check) => (
						<CheckLine key={check.position} check={check} />
					))}
				</ul>
				<Button
					variant="outline"
					className="w-full md:w-32"
					aria-expanded={recording}
					aria-label={recording ? "Close the test" : `Record a test of ${filament.name}`}
					onClick={() => setRecording(!recording)}
				>
					{recording ? "Close" : "Record test"}
				</Button>
			</div>
			{recording && (
				<RecordTestForm
					filament={filament}
					fitted={props.fitted}
					nozzles={props.nozzles}
					beds={props.beds}
					onSaved={() => setRecording(false)}
				/>
			)}
		</li>
	)
}
