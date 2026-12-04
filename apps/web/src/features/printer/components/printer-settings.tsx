import { useState } from "react"
import { heaterWords, printerMaximumC, speedWords } from "@/features/now/printer-control-wording"
import { Button } from "@/features/shared/ui/button"
import { Input } from "@/features/shared/ui/input"
import { cn } from "@/lib/utils"
import type { HeaterName, PrinterOrder, SpeedLevel } from "@/models/printer-command"
import type { Heater, PrinterStatus } from "@/models/printer-status"

const speedLevels: ReadonlyArray<SpeedLevel> = ["silent", "standard", "sport", "ludicrous"]

// Sport and Ludicrous raise the flow, so they ask first.
const fastLevels: ReadonlySet<SpeedLevel> = new Set(["sport", "ludicrous"])

// A thumb needs the taller target on a phone, and a mouse the compact one on a desktop.
const control = "h-12 px-4 text-base lg:h-9 lg:px-3 lg:text-sm"

interface PrinterSettingsProps {
	status: PrinterStatus
	disabled: boolean
	send: (order: PrinterOrder) => void
}

// Temperatures in one column and speed with the fans in the other, so on a desktop everything stands in view at once.
export function PrinterSettings(props: PrinterSettingsProps) {
	const status = props.status
	const printing = status.state === "printing" || status.state === "paused"
	const heaters: ReadonlyArray<{ name: HeaterName; heater: Heater | undefined }> = [
		{ name: "left-nozzle", heater: status.leftNozzle },
		{ name: "right-nozzle", heater: status.rightNozzle },
		{ name: "bed", heater: status.bed },
		{ name: "chamber", heater: status.chamber },
	]
	const present = heaters.flatMap(({ name, heater }) =>
		heater === undefined ? [] : [{ name, heater }],
	)

	return (
		<div className="grid gap-6 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] lg:gap-12">
			<section className="flex flex-col gap-1">
				<h3 className="text-xs text-muted-foreground">Temperatures</h3>
				<ul aria-label={printing ? "Temperatures" : "Heaters"} className="flex flex-col">
					{present.map(({ name, heater }) => (
						<HeaterRow
							key={name}
							name={name}
							heater={heater}
							controls={!printing}
							disabled={props.disabled}
							send={props.send}
						/>
					))}
				</ul>
				{printing && (
					<p className="text-xs text-muted-foreground">
						The heaters can be set once the print is over.
					</p>
				)}
			</section>
			<div className="flex flex-col gap-5">
				{printing && <SpeedControl status={status} disabled={props.disabled} send={props.send} />}
				{status.fans.length > 0 && (
					<section className="flex flex-col gap-1">
						<h3 className="text-xs text-muted-foreground">Fans</h3>
						<ul aria-label="Fans" className="flex flex-wrap gap-x-6 gap-y-1">
							{status.fans.map((fan) => (
								<li key={fan.id} className="text-sm">
									{fan.name} fan {fan.percent}%
								</li>
							))}
						</ul>
					</section>
				)}
			</div>
		</div>
	)
}

interface SpeedControlProps {
	status: PrinterStatus
	disabled: boolean
	send: (order: PrinterOrder) => void
}

function SpeedControl(props: SpeedControlProps) {
	const [asking, setAsking] = useState<SpeedLevel | undefined>(undefined)
	const speed = props.status.speed

	const go = (level: SpeedLevel) => {
		setAsking(undefined)
		props.send({ kind: "speed", level })
	}

	return (
		<fieldset className="flex flex-col gap-1">
			<legend className="pb-1 text-xs text-muted-foreground">Speed</legend>
			<div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:max-w-xl">
				{speedLevels.map((level) => (
					<Button
						key={level}
						className={control}
						variant={speed === level ? "default" : "outline"}
						aria-pressed={speed === level}
						disabled={props.disabled || speed === level}
						onClick={() => (fastLevels.has(level) ? setAsking(level) : go(level))}
					>
						{speedWords[level]}
					</Button>
				))}
			</div>
			{asking !== undefined && (
				<div role="alertdialog" aria-label="Change the speed" className="flex flex-col gap-2 pt-1">
					<p className="text-sm">
						{speedWords[asking]} raises the flow and may pass a filament's flow limit. The finish
						time changes with the speed.
					</p>
					<div className="flex gap-2">
						<Button className={control} onClick={() => setAsking(undefined)}>
							Keep the speed
						</Button>
						<Button className={control} variant="outline" onClick={() => go(asking)}>
							Print at {speedWords[asking]}
						</Button>
					</div>
				</div>
			)}
		</fieldset>
	)
}

interface HeaterRowProps {
	name: HeaterName
	heater: Heater
	// False during a print, when the row only reads.
	controls: boolean
	disabled: boolean
	send: (order: PrinterOrder) => void
}

function HeaterRow(props: HeaterRowProps) {
	const [target, setTarget] = useState("")
	const [asking, setAsking] = useState(false)
	const maximum = printerMaximumC[props.name]
	const wanted = Number(target)
	const valid = target !== "" && Number.isInteger(wanted) && wanted >= 0 && wanted <= maximum
	const label = heaterWords[props.name]
	const heating = props.heater.target !== undefined && props.heater.target > 0

	const heat = () => {
		setAsking(false)
		setTarget("")
		props.send({ kind: "temperature", heater: props.name, targetC: wanted })
	}

	return (
		<li className="flex flex-col gap-1 border-b py-1.5 last:border-b-0">
			<div className="flex items-center gap-2">
				<label htmlFor={`target-${props.name}`} className="min-w-0 flex-1 text-sm font-medium">
					{label}
				</label>
				<span className="w-10 text-right text-sm tabular-nums lg:w-12">
					{Math.round(props.heater.current)}°
				</span>
				<span
					className={cn(
						"w-14 text-sm tabular-nums lg:w-16",
						heating ? "text-foreground" : "text-muted-foreground",
					)}
				>
					{heating ? `→ ${Math.round(props.heater.target ?? 0)}°` : "off"}
				</span>
				{props.controls && (
					<>
						<Input
							id={`target-${props.name}`}
							className="h-12 w-16 text-base lg:h-9 lg:text-sm"
							inputMode="numeric"
							placeholder="°C"
							value={target}
							onChange={(event) => {
								setAsking(false)
								setTarget(event.currentTarget.value)
							}}
							onKeyDown={(event) => {
								if (event.key !== "Enter" || !valid || props.disabled) return

								if (wanted === 0) heat()
								else setAsking(true)
							}}
						/>
						<Button
							className={control}
							variant="outline"
							disabled={props.disabled || !valid}
							onClick={() => (wanted === 0 ? heat() : setAsking(true))}
						>
							Heat
						</Button>
						<Button
							className={cn(control, !heating && "hidden lg:invisible lg:inline-flex")}
							variant="ghost"
							disabled={props.disabled || !heating}
							onClick={() => props.send({ kind: "temperature", heater: props.name, targetC: 0 })}
						>
							Off
						</Button>
					</>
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
					<p className="text-sm">
						The {label.toLowerCase()} heats to {wanted} °C and stays hot until someone turns it off.
					</p>
					<div className="flex gap-2">
						<Button className={control} onClick={() => setAsking(false)}>
							Keep it cold
						</Button>
						<Button className={control} variant="outline" disabled={props.disabled} onClick={heat}>
							Heat to {wanted} °C
						</Button>
					</div>
				</div>
			)}
		</li>
	)
}
