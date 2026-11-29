import { useSyncExternalStore } from "react"
import { apiKeyStore } from "@/services/api/api-key"

export const useApiKey = () => useSyncExternalStore(apiKeyStore.subscribe, apiKeyStore.getSnapshot)
