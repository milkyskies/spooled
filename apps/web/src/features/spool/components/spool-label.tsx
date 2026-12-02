import { QRCodeSVG } from "qrcode.react"
import { labelCodeMillimetres, labelShopLine, spoolAddress } from "@/features/spool/spool-label"
import { swatchBackground } from "@/lib/swatch-background"
import type { Filament } from "@/models/filament"
import type { Spool } from "@/models/spool"

interface SpoolLabelProps {
	spool: Spool
	filament: Filament | undefined
}

// The label is drawn in the browser, so the phone's own fonts apply and Japanese names print without empty boxes. Its size is in millimetres so the print dialog keeps it.
export function SpoolLabel(props: SpoolLabelProps) {
	const { spool, filament } = props

	return (
		<div
			className="print-label flex h-[30mm] w-[60mm] shrink-0 items-center gap-[2mm] overflow-hidden border border-foreground/40 bg-white p-[2mm] text-black"
			lang="ja"
		>
			<QRCodeSVG
				value={spoolAddress(window.location.origin, spool.id)}
				size={labelCodeMillimetres * 4}
				marginSize={0}
				className="shrink-0"
				style={{ width: `${labelCodeMillimetres}mm`, height: `${labelCodeMillimetres}mm` }}
			/>
			<div className="flex min-w-0 flex-1 flex-col gap-[1mm] text-[8pt] leading-tight">
				<span className="line-clamp-3 font-semibold break-words">
					{filament?.name ?? spool.filamentKey}
				</span>
				<span>{filament?.material ?? ""}</span>
				<span
					className="block h-[4mm] w-full border border-black/40"
					style={{ background: swatchBackground(filament?.colourHex, filament?.speckleColourHex) }}
				/>
				<span className="truncate">{labelShopLine(spool.shop, spool.purchasedOn)}</span>
			</div>
		</div>
	)
}
