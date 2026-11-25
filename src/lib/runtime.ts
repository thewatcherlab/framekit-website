import { env } from "cloudflare:workers";
import { Effect, Layer, ManagedRuntime } from "effect";
import { FetchHttpClient } from "effect/http";
import { DiscordWebhook } from "./discord";
import { toHttpResponse } from "./handlers";
import {
	JsonApiError,
	RateLimiter,
	RateLimitExceeded,
	ReportStorage,
	StorageError,
	TextApiError,
} from "./report";
import { ResendMailer } from "./resend";

const ReportStorageLive = Layer.sync(ReportStorage, () =>
	ReportStorage.of({
		head: (key) =>
			Effect.tryPromise({
				try: () => env.REPORT_FILES.head(key),
				catch: (cause) => new StorageError({ operation: "head", cause }),
			}),
		get: (key, options) =>
			Effect.tryPromise({
				try: () => env.REPORT_FILES.get(key, options),
				catch: (cause) => new StorageError({ operation: "get", cause }),
			}),
		delete: (key) =>
			Effect.tryPromise({
				try: () => env.REPORT_FILES.delete(key),
				catch: (cause) => new StorageError({ operation: "delete", cause }),
			}),
		createMultipartUpload: (key, options) =>
			Effect.tryPromise({
				try: () => env.REPORT_FILES.createMultipartUpload(key, options),
				catch: (cause) => new StorageError({ operation: "createMultipartUpload", cause }),
			}),
		resumeMultipartUpload: (key, uploadId) =>
			Effect.sync(() => env.REPORT_FILES.resumeMultipartUpload(key, uploadId)),
	}),
);

const RateLimiterLive = Layer.sync(RateLimiter, () =>
	RateLimiter.of({
		limit: Effect.fn("RateLimiter.limit")(function* (request, prefix) {
			const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
			const { success } = yield* Effect.tryPromise({
				try: () => env.REPORT_LIMITER.limit({ key: `${prefix}:${ip}` }),
				catch: (cause) => new StorageError({ operation: "rateLimit", cause }),
			});
			if (!success) return yield* new RateLimitExceeded({ prefix });
		}),
	}),
);

const HttpServicesLayer = Layer.mergeAll(DiscordWebhook.layer, ResendMailer.layer).pipe(
	Layer.provide(FetchHttpClient.layer),
);

export const AppLayer = Layer.mergeAll(ReportStorageLive, RateLimiterLive, HttpServicesLayer);

const appMemoMap = Layer.makeMemoMapUnsafe();

export const appRuntime = ManagedRuntime.make(AppLayer, { memoMap: appMemoMap });

export type AppServices = Layer.Success<typeof AppLayer>;

export const runApiRoute = (
	effect: Effect.Effect<Response, JsonApiError | TextApiError | RateLimitExceeded | StorageError, AppServices>,
) => appRuntime.runPromise(toHttpResponse(effect));
