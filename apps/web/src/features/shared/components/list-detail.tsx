import { type ReactNode, useEffect, useRef } from "react"
import { cn } from "@/lib/utils"

interface ListDetailProps {
	list: ReactNode
	// The selected row's panel, or undefined while nothing is selected.
	detail: ReactNode | undefined
	detailKey: string | undefined
	placeholder: ReactNode
	// Content above the list and the detail, such as filters, which steps aside while a narrow page shows the detail alone.
	top?: ReactNode
	// Content below the list that steps aside while a narrow page shows the detail alone.
	children?: ReactNode
}

// From 52rem wide the list and the selected row's detail sit side by side, the detail held in view while the list scrolls. Narrower, the detail replaces the list as a view of its own.
export function ListDetail(props: ListDetailProps) {
	const listElement = useRef<HTMLDivElement>(null)
	const showing = props.detail !== undefined

	useEffect(() => {
		const listHidden = listElement.current?.offsetParent === null

		if (props.detailKey !== undefined && listHidden) window.scrollTo({ top: 0 })
	}, [props.detailKey])

	return (
		<div className="@container/split">
			<div className="flex flex-col gap-8">
				<div className="flex flex-col gap-5">
					{props.top !== undefined && (
						<div className={cn("flex flex-col gap-6", showing && "hidden @split/split:flex")}>
							{props.top}
						</div>
					)}
					<div className="flex flex-col gap-6 @split/split:grid @split/split:grid-cols-[minmax(0,1fr)_21rem] @split/split:items-start">
						<div
							ref={listElement}
							className={cn("min-w-0", showing && "hidden @split/split:block")}
						>
							{props.list}
						</div>
						<aside
							className={cn(
								"min-w-0 @split/split:sticky @split/split:top-6 @split/split:max-h-[calc(100dvh-3rem)] @split/split:overflow-y-auto @split/split:tile @split/split:p-4",
								!showing && "hidden @split/split:block",
							)}
						>
							{props.detail ?? props.placeholder}
						</aside>
					</div>
				</div>
				{props.children !== undefined && (
					<div className={cn("flex flex-col gap-8", showing && "hidden @split/split:flex")}>
						{props.children}
					</div>
				)}
			</div>
		</div>
	)
}
