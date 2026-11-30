import { Option } from "effect"
import type { NozzleFlow } from "../models/nozzle"

type NozzleType = { readonly flow: NozzleFlow; readonly material: string }

// The letters and digits Bambu Studio reads in src/slic3r/GUI/DeviceCore/DevNozzleSystem.cpp lines 853 to 868 at commit b3a27f6669ef4ae7ecf75f1d5c921b019a97e5da. Its U and T are TPU nozzles, which no recorded flow stands for.
const flows: ReadonlyMap<string, NozzleFlow> = new Map([
	["S", "standard"],
	["A", "standard"],
	["X", "standard"],
	["H", "high_flow"],
	["E", "high_flow"],
	["B", "e3d_high_flow"],
])

const materials: ReadonlyMap<string, string> = new Map([
	["00", "Stainless steel"],
	["01", "Hardened steel"],
	["05", "Tungsten carbide"],
])

// None for a code that is not a nozzle or holds a letter or digits Bambu Studio does not name.
export const decodeNozzleType = (code: string): Option.Option<NozzleType> => {
	// The code can end in the diameter, as in HS01-0.4, which the printer also reports on its own.
	const parts = code.match(/^H([A-Z])(\d{2})(?:-.+)?$/u)

	return Option.all({
		flow: Option.fromNullishOr(flows.get(parts?.[1] ?? "")),
		material: Option.fromNullishOr(materials.get(parts?.[2] ?? "")),
	})
}
