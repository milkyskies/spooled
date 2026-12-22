import { queryOptions } from "@tanstack/react-query"
import {
	designsGetDesignRenderFile,
	designsListDesignRenders,
} from "@/services/api/_generated/spooled"
import { designKeys } from "./design-keys"

export const getDesignRendersQueryOptions = (slug: string) =>
	queryOptions({
		queryKey: designKeys.renders(slug),
		queryFn: () => designsListDesignRenders(slug),
	})
