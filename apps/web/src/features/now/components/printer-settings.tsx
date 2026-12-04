import { Lightbulb, LightbulbOff, Minus, Plus } from "lucide-react"
import { useState } from "react"
import {
	fanStep,
	heaterWords,
	lightOffWarning,
	printerMaximumC,
	speedWords,
} from "@/features/now/printer-control-wording"
import { Button } from "@/features/shared/ui/button"
import { Input } from "@/features/shared/ui/input"
import type { HeaterName, PrinterOrder, SpeedLevel } from "@/models/printer-command"
import type { Heater, PrinterStatus } from "@/models/printer-status"

const speedLevels: ReadonlyArray<SpeedLevel> = ["silent", "standard", "sport", "ludicrous"]

// Sport and Ludicrous raise the flow, so they ask first.
const fastLevels: ReadonlySet<SpeedLevel> = new Set(["sport", "ludicrous"])

type Asking =
	| { readonly kind: "light-off" }
	| { readonly kind: "speed"; readonly level: SpeedLevel }

interface PrinterSettingsProps {
	status: PrinterStatus
	disabled: boolean
	send: (order: PrinterOrder) => void
}

export function PrinterSettings(props: PrinterSettingsProps) {
	const [asking, setAsking] = useState<Asking | undefined>(undefined)
	const status = props.status
	const printing = status.state === "printing" || status.state === "paused"

	const go = (order: PrinterOrder) => {
		setAsking(undefined)
		props.send(order)
	}

	const heaters: ReadonlyArray<{ name: HeaterName; heater: Heater | undefined }> = [
		{ name: "left-nozzle", heater: status.leftNozzle },
		{ name: "right-nozzle", heater: status.rightNozzle },
		{ name: "bed", heater: status.bed },
		{ name: "chamber", heater: status.chamber },
	]

	return (
		<div className="flex flex-col gap-3">
			{status.lightOn !== undefined && (
				<div className="flex items-center gap-2">
					<Button
						variant="outline"
						disabled={props.disabled}
						onClick={() =>
							status.lightOn
								? printing
									? setAsking({ kind: "light-off" })
									: go({ kind: "light", on: false })
								: go({ kind: "light", on: true })
						}
					>
						{status.lightOn ? <LightbulbOff /> : <Lightbulb />}
						{status.lightOn ? "Light off" : "Light on"}
					</Button>
				</div>
			)}
			{asking?.kind === "light-off" && (
				<div role="alertdialog" aria-label="Turn the light off" className="flex flex-col gap-2">
					<p className="text-sm">{lightOffWarning} Turn the light off?</p>
					<div className="flex gap-2">
						<Button onClick={() => setAsking(undefined)}>Keep it on</Button>
						<Button variant="outline" onClick={() => go({ kind: "light", on: false })}>
							Turn it off
						</Button>
					</div>
				</div>
			)}
			{printing && (
				<fieldset className="flex flex-col gap-1">
					<legend className="text-xs text-muted-foreground">Speed</legend>
					<div className="flex flex-wrap gap-2">
						{speedLevels.map((level) => (
							<Button
								key={level}
								size="sm"
								variant={status.speed === level ? "default" : "outline"}
								aria-pressed={status.speed === level}
								disabled={props.disabled || status.speed === level}
								onClick={() =>
									fastLevels.has(level)
										? setAsking({ kind: "speed", level })
										: go({ kind: "speed", level })
								}
							>
								{speedWords[level]}
							</Button>
						))}
					</div>
				</fieldset>
			)}
			{asking?.kind === "speed" && (
				<div role="alertdialog" aria-label="Change the speed" className="flex flex-col gap-2">
					<p className="text-sm">
						{speedWords[asking.level]} raises the flow and may pass a filament's flow limit. The
						finish time changes with the speed.
					</p>
					<div className="flex gap-2">
						<Button onClick={() => setAsking(undefined)}>Keep the speed</Button>
						<Button variant="outline" onClick={() => go({ kind: "speed", level: asking.level })}>
							Print at {speedWords[asking.level]}
						</Button>
					</div>
				</div>
			)}
			{status.fans.length > 0 && (
				<ul aria-label="Fans" className="flex flex-col gap-1">
					{status.fans.map((fan) => (
						<li key={fan.id} className="flex items-center gap-2 text-sm">
							<span className="flex-1">
								{fan.name} fan {fan.percent}%
							</span>
							<Button
								size="icon-sm"
								variant="outline"
								aria-label={`Slow the ${fan.name.toLowerCase()} fan`}
								disabled={props.disabled || fan.percent <= 0}
								onClick={() => go({ kind: "fan", fan: fan.id, percent: fanStep(fan.percent, -1) })}
							>
								<Minus />
							</Button>
							<Button
								size="icon-sm"
								variant="outline"
								aria-label={`Speed up the ${fan.name.toLowerCase()} fan`}
								disabled={props.disabled || fan.percent >= 100}
								onClick={() => go({ kind: "fan", fan: fan.id, percent: fanStep(fan.percent, 1) })}
							>
								<Plus />
							</Button>
						</li>
					))}
				</ul>
			)}
			{!printing && (
				<ul aria-label="Heaters" className="flex flex-col gap-2">
					{heaters.flatMap(({ name, heater }) =>
						heater === undefined
							? []
							: [
									<HeaterControl
										key={name}
										name={name}
										heater={heater}
										disabled={props.disabled}
										send={go}
									/>,
								],
					)}
				</ul>
			)}
		</div>
	)
}

interface HeaterControlProps {
	name: HeaterName
	heater: Heater
	disabled: boolean
	send: (order: PrinterOrder) => void
}

function HeaterControl(props: HeaterControlProps) {
	const [target, setTarget] = useState("")
	const [asking, setAsking] = useState(false)
	const maximum = printerMaximumC[props.name]
	const wanted = Number(target)
	const valid = target !== "" && Number.isInteger(wanted) && wanted >= 0 && wanted <= maximum
	const label = heaterWords[props.name]
	const heating = props.heater.target !== undefined && props.heater.target > 0

	const heat = () => {
		setAsking(false)
		props.send({ kind: "temperature", heater: props.name, targetC: wanted })
	}

	return (
		<li className="flex flex-col gap-1 text-sm">
			<div className="flex items-center gap-2">
				<label htmlFor={`target-${props.name}`} className="flex-1">
					{label} {Math.round(props.heater.current)}°
					{heating ? ` of ${Math.round(props.heater.target ?? 0)}°` : ""}
				</label>
				<Input
					id={`target-${props.name}`}
					className="w-20"
					inputMode="numeric"
					placeholder="°C"
					value={target}
					onChange={(event) => {
						setAsking(false)
						setTarget(event.currentTarget.value)
					}}
				/>
				<Button
					size="sm"
					variant="outline"
					disabled={props.disabled || !valid}
					onClick={() => (wanted === 0 ? heat() : setAsking(true))}
				>
					Heat
				</Button>
				{heating && (
					<Button
						size="sm"
						variant="ghost"
						disabled={props.disabled}
						onClick={() => props.send({ kind: "temperature", heater: props.name, targetC: 0 })}
					>
						Off
					</Button>
				)}
			</div>
			{target !== "" && !valid && (
				<p className="text-xs text-late">
					The {label.toLowerCase()} goes up to {maximum} °C on this printer.
				</p>
			)}
			{asking && valid && (
				<div
					role="alertdialog"
					aria-label={`Heat the ${label.toLowerCase()}`}
					className="flex flex-col gap-2"
				>
					<p>
						The {label.toLowerCase()} heats to {wanted} °C and stays hot until someone turns it off.
					</p>
					<div className="flex gap-2">
						<Button size="sm" onClick={() => setAsking(false)}>
							Keep it cold
						</Button>
						<Button size="sm" variant="outline" disabled={props.disabled} onClick={heat}>
							Heat to {wanted} °C
						</Button>
					</div>
				</div>
			)}
		</li>
	)
}
