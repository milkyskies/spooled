import { createContext, type ReactNode, useContext } from "react"
import { useCamera } from "@/features/now/use-camera"

type Camera = ReturnType<typeof useCamera>

const CameraContext = createContext<Camera | undefined>(undefined)

interface CameraProviderProps {
	children: ReactNode
}

// The rail and the Now page show the same camera, and the printer serves one stream at a time, so every picture on screen shares one watcher.
export function CameraProvider(props: CameraProviderProps) {
	const camera = useCamera()

	return <CameraContext value={camera}>{props.children}</CameraContext>
}

// Outside a provider, such as in a test of one panel, the camera is the component's own. It opens no stream until asked.
export const useSharedCamera = (): Camera => {
	const own = useCamera()

	return useContext(CameraContext) ?? own
}
