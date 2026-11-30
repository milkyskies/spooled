import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface WarningProps {
	icon: LucideIcon
	title: string
	className?: string | undefined
	children: ReactNode
}

export function Warning(props: WarningProps) {
	return (
		<div className={cn("flex overflow-hidden rounded-md bg-late/15", props.className)}>
			<div className="flex w-9 shrink-0 justify-center bg-late pt-2.5 text-background">
				<props.icon aria-hidden className="size-4" />
			</div>
			<div className="min-w-0 px-3 py-2 text-sm wrap-anywhere">
				<p className="font-medium">{props.title}</p>
				<ul className="flex flex-col gap-1 text-xs">{props.children}</ul>
			</div>
		</div>
	)
}
