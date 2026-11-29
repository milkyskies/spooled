import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreatePostInput, createPost } from "../../application/use-case/create-post"
import { GetPostInput, getPost } from "../../application/use-case/get-post"
import { listPosts } from "../../application/use-case/list-posts"
import { Post } from "../../domain/models/post"
import type { PostRepository } from "../../domain/repositories/post-repository"
import type { IdGenerator } from "../../domain/services/id-generator"

const CreatePostTool = Tool.make("CreatePost", {
	description: "Create a new post",
	parameters: CreatePostInput,
	success: Post,
})

const GetPostTool = Tool.make("GetPost", {
	description: "Get a single post by id",
	parameters: GetPostInput,
	success: Post,
})

// MCP structuredContent must be an object, so a list result is wrapped in a single-key struct.
const ListPostsTool = Tool.make("ListPosts", {
	description: "List all posts",
	success: Schema.Struct({ posts: Schema.Array(Post) }),
})

export const PostsToolkit = Toolkit.make(CreatePostTool, GetPostTool, ListPostsTool)

// Tool `dependencies` are per-request services that only MCP middleware can provide, so app-wide services are captured once when the handler layer is built.
export const PostsToolHandlersLive = PostsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<PostRepository | IdGenerator>()

		return {
			CreatePost: (input) => createPost(input).pipe(Effect.provide(services), Effect.orDie),
			GetPost: (input) => getPost(input).pipe(Effect.provide(services), Effect.orDie),
			ListPosts: () =>
				listPosts({}).pipe(
					Effect.map((posts) => ({ posts })),
					Effect.provide(services),
					Effect.orDie,
				),
		}
	}),
)
