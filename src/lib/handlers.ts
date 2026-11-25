import { Effect, Predicate, Result } from "effect";
import { frame } from "../config/frame";
import { DiscordWebhook } from "./discord";
import { ResendMailer } from "./resend";
import {
	decodeReportDescription,
	decodeReportEmail,
	decodeReportKey,
	decodeReportTitle,
	decodeUploadPartLength,
	decodeUploadParts,
	decodeUploadPutParams,
	decodeUploadRef,
	decodeUploadVideoMeta,
	decodeUploadVideoSize,
	JsonApiError,
	json,
	newReportKey,
	RateLimiter,
	RateLimitExceeded,
	ReportStorage,
	size,
	StorageError,
	TextApiError,
} from "./report";

export type ReportDeliveryConfig = {
	readonly resendApiKey?: string;
	readonly reportFrom: string;
	readonly reportTo?: string;
	readonly discordWebhookUrl?: string;
};

export type GumroadConfig = {
	readonly pingToken?: string;
	readonly sellerId?: string;
	readonly salesWebhookUrl?: string;
	readonly fallbackWebhookUrl?: string;
};

const sameText = (a: string, b: string) => {
	const x = new TextEncoder().encode(a);
	const y = new TextEncoder().encode(b);
	let diff = x.length ^ y.length;
	for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
	return diff === 0;
};

export const toHttpResponse = <R>(
	effect: Effect.Effect<Response, JsonApiError | TextApiError | RateLimitExceeded | StorageError, R>,
) =>
	effect.pipe(
		Effect.catchTags({
			JsonApiError: (e) => Effect.succeed(json(e.status, { error: e.error })),
			TextApiError: (e) => Effect.succeed(new Response(e.message, { status: e.status })),
			RateLimitExceeded: (e) =>
				Effect.succeed(
					json(429, {
						error:
							e.prefix === "upload"
								? "Too many uploads. Try again in a minute."
								: "Too many reports. Try again in a minute.",
					}),
				),
			StorageError: (e) =>
				Effect.logError("Storage operation failed", { operation: e.operation, cause: e.cause }).pipe(
					Effect.as(json(500, { error: "Internal server error." })),
				),
		}),
	);

export const handleReportPost = Effect.fn("handleReportPost")(function* (
	request: Request,
	url: URL,
	config: ReportDeliveryConfig,
) {
	const { files: maxFiles, imageBytes, imageTotalBytes, videoBytes } = frame.reportLimits;

	const length = Number(request.headers.get("content-length") ?? 0);
	if (length > imageTotalBytes + 1024 * 1024) {
		return yield* new JsonApiError({ status: 413, error: `Images can add up to ${size(imageTotalBytes)}.` });
	}

	const limiter = yield* RateLimiter;
	yield* limiter.limit(request, "report");

	const form = yield* Effect.tryPromise({
		try: () => request.formData(),
		catch: () => new JsonApiError({ status: 400, error: "The report couldn't be read." }),
	});

	if (String(form.get("company") ?? "").trim()) return json(200, { ok: true });

	const title = yield* decodeReportTitle(String(form.get("title") ?? "")).pipe(
		Effect.mapError(() => new JsonApiError({ status: 400, error: "Add a title of up to 120 characters." })),
	);
	const email = yield* decodeReportEmail(String(form.get("email") ?? "")).pipe(
		Effect.mapError(() => new JsonApiError({ status: 400, error: "Add a valid email address." })),
	);
	const description = yield* decodeReportDescription(String(form.get("description") ?? "")).pipe(
		Effect.mapError(() => new JsonApiError({ status: 400, error: "Add a description of up to 5000 characters." })),
	);

	const images = form.getAll("attachments").filter((value): value is File => value instanceof File && value.size > 0);
	const videoKeys = [...new Set(form.getAll("videos").map(String))];
	if (images.length + videoKeys.length > maxFiles) {
		return yield* new JsonApiError({ status: 400, error: `Attach up to ${maxFiles} files.` });
	}

	let total = 0;
	for (const image of images) {
		if (!image.type.startsWith("image/")) {
			return yield* new JsonApiError({ status: 400, error: "Attachments must be images; videos upload separately." });
		}
		if (image.size > imageBytes) {
			return yield* new JsonApiError({ status: 400, error: `Each image can be up to ${size(imageBytes)}.` });
		}
		total += image.size;
	}
	if (total > imageTotalBytes) {
		return yield* new JsonApiError({ status: 413, error: `Images can add up to ${size(imageTotalBytes)}.` });
	}

	const storage = yield* ReportStorage;
	const videos = yield* Effect.forEach(videoKeys, (rawKey) =>
		Effect.gen(function* () {
			const key = yield* decodeReportKey(rawKey).pipe(
				Effect.mapError(() => new JsonApiError({ status: 400, error: "A video didn't finish uploading. Try again." })),
			);
			const object = yield* storage.head(key);
			if (!object || object.size > videoBytes) {
				return yield* new JsonApiError({ status: 400, error: "A video didn't finish uploading. Try again." });
			}
			return {
				name: object.customMetadata?.originalName || key.split("/").pop()!,
				bytes: object.size,
				link: new URL(`/api/report/file/${key.split("/").map(encodeURIComponent).join("/")}`, url).href,
			};
		}),
	);

	const userAgent = request.headers.get("user-agent") ?? "Unknown";
	const payload = { title, email, description, userAgent, images, videos };
	const resend = yield* ResendMailer;
	const discord = yield* DiscordWebhook;

	const channels = [
		...(config.resendApiKey && config.reportTo
			? [
					resend.sendBugReport(
						{ apiKey: config.resendApiKey, from: config.reportFrom, to: config.reportTo },
						payload,
					),
				]
			: []),
		...(config.discordWebhookUrl ? [discord.postBugReport(config.discordWebhookUrl, payload)] : []),
	];

	if (!channels.length) {
		yield* Effect.logError(
			"Neither email (RESEND_API_KEY + REPORT_TO) nor DISCORD_WEBHOOK_URL is set; the bug report wasn't sent.",
		);
		return yield* new JsonApiError({ status: 503, error: "Reports can't be sent right now." });
	}

	const results = yield* Effect.all(
		channels.map((channel) => Effect.result(channel)),
		{ concurrency: "unbounded" },
	);

	yield* Effect.forEach(results, (result) =>
		Result.isFailure(result) ? Effect.logError("A report channel failed", { error: result.failure }) : Effect.void,
	);

	if (results.some(Result.isSuccess)) return json(200, { ok: true });
	return yield* new JsonApiError({ status: 502, error: "The report couldn't be sent." });
});

export const handleUploadPost = Effect.fn("handleUploadPost")(function* (request: Request, url: URL) {
	const { videoBytes } = frame.reportLimits;
	const step = url.searchParams.get("step");
	const rawBody = yield* Effect.tryPromise({
		try: () => request.json(),
		catch: () => new JsonApiError({ status: 400, error: "The upload couldn't be read." }),
	});
	if (!Predicate.isObject(rawBody)) {
		return yield* new JsonApiError({ status: 400, error: "The upload couldn't be read." });
	}
	const body = rawBody as Record<string, unknown>;

	const storage = yield* ReportStorage;
	const limiter = yield* RateLimiter;

	if (step === "create") {
		const meta = yield* decodeUploadVideoMeta(body).pipe(
			Effect.mapError(() => new JsonApiError({ status: 400, error: "Only videos are uploaded this way." })),
		);
		yield* decodeUploadVideoSize(body.size).pipe(
			Effect.mapError(() => new JsonApiError({ status: 400, error: `Each video can be up to ${size(videoBytes)}.` })),
		);
		yield* limiter.limit(request, "upload");
		const key = yield* newReportKey(meta.name);
		const upload = yield* storage.createMultipartUpload(key, {
			httpMetadata: { contentType: meta.type },
			customMetadata: { originalName: meta.name.slice(0, 200) },
		});
		return json(200, { key: upload.key, uploadId: upload.uploadId });
	}

	const ref = yield* decodeUploadRef(body).pipe(
		Effect.mapError(() => new JsonApiError({ status: 400, error: "That upload doesn't exist." })),
	);
	const upload = yield* storage.resumeMultipartUpload(ref.key, ref.uploadId);

	if (step === "complete") {
		const parts = yield* decodeUploadParts(body.parts).pipe(
			Effect.mapError(() => new JsonApiError({ status: 400, error: "The upload is missing parts." })),
		);
		const object = yield* Effect.tryPromise({
			try: () => upload.complete([...parts]),
			catch: () => new JsonApiError({ status: 400, error: "The upload couldn't be finished." }),
		});
		if (object.size > videoBytes) {
			yield* storage.delete(ref.key);
			return yield* new JsonApiError({ status: 400, error: `Each video can be up to ${size(videoBytes)}.` });
		}
		return json(200, { key: object.key });
	}

	if (step === "abort") {
		yield* Effect.ignore(Effect.tryPromise(() => upload.abort()));
		return json(200, { ok: true });
	}

	return yield* new JsonApiError({ status: 400, error: "Unknown upload step." });
});

export const handleUploadPut = Effect.fn("handleUploadPut")(function* (request: Request, url: URL) {
	const params = yield* decodeUploadPutParams({
		key: url.searchParams.get("key"),
		uploadId: url.searchParams.get("uploadId"),
		part: url.searchParams.get("part"),
	}).pipe(Effect.mapError(() => new JsonApiError({ status: 400, error: "That upload doesn't exist." })));

	// R2 requires a known Content-Length up front to stream a multipart part.
	yield* decodeUploadPartLength(request.headers.get("content-length")).pipe(
		Effect.mapError(() => new JsonApiError({ status: 400, error: "That part is the wrong size." })),
	);
	if (!request.body) {
		return yield* new JsonApiError({ status: 400, error: "That part is the wrong size." });
	}

	const storage = yield* ReportStorage;
	const upload = yield* storage.resumeMultipartUpload(params.key, params.uploadId);
	const uploaded = yield* Effect.tryPromise({
		try: () => upload.uploadPart(params.part, request.body!),
		catch: () => new JsonApiError({ status: 400, error: "That part couldn't be uploaded." }),
	});
	return json(200, { partNumber: uploaded.partNumber, etag: uploaded.etag });
});

export const handleReportFileGet = Effect.fn("handleReportFileGet")(function* (rawKey: string, request: Request) {
	const key = yield* decodeReportKey(rawKey).pipe(
		Effect.mapError(() => new TextApiError({ status: 404, message: "Not found" })),
	);

	const storage = yield* ReportStorage;
	const object = yield* storage.get(key, { range: request.headers, onlyIf: request.headers });
	if (!object) return yield* new TextApiError({ status: 404, message: "Not found" });

	const headers = new Headers();
	object.writeHttpMetadata(headers);
	headers.set("etag", object.httpEtag);
	headers.set("accept-ranges", "bytes");
	headers.set("cache-control", "private, max-age=3600");
	headers.set("x-robots-tag", "noindex");
	headers.set("content-disposition", "inline");

	if (!("body" in object)) return new Response(null, { status: 304, headers });

	const range = object.range as { offset?: number; length?: number; suffix?: number } | undefined;
	if (range && request.headers.has("range")) {
		const offset = range.suffix !== undefined ? object.size - range.suffix : (range.offset ?? 0);
		const length = range.suffix ?? range.length ?? object.size - offset;
		headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
		headers.set("content-length", String(length));
		return new Response(object.body, { status: 206, headers });
	}

	headers.set("content-length", String(object.size));
	return new Response(object.body, { headers });
});

export const handleGumroadPost = Effect.fn("handleGumroadPost")(function* (
	request: Request,
	url: URL,
	config: GumroadConfig,
) {
	const token = url.searchParams.get("token") ?? "";
	if (!config.pingToken || !sameText(token, config.pingToken)) {
		return yield* new TextApiError({ status: 404, message: "Not found" });
	}

	const ping = yield* Effect.tryPromise({
		try: () => request.formData(),
		catch: () => new TextApiError({ status: 400, message: "Bad request" }),
	});
	const field = (name: string) => String(ping.get(name) ?? "").trim();

	if (config.sellerId && field("seller_id") !== config.sellerId) {
		return yield* new TextApiError({ status: 404, message: "Not found" });
	}

	const webhookUrl = config.salesWebhookUrl || config.fallbackWebhookUrl;
	if (!webhookUrl) {
		yield* Effect.logError("No Discord webhook is set; the Gumroad ping wasn't posted.");
		return yield* new TextApiError({ status: 503, message: "Not configured" });
	}

	const discord = yield* DiscordWebhook;
	yield* discord
		.postGumroadSale(webhookUrl, {
			productName: field("product_name"),
			email: field("email"),
			fullName: field("full_name"),
			cents: Number(field("price")) || 0,
			currency: (field("currency") || "usd").toUpperCase(),
			isTest: field("test") === "true",
			refunded: field("refunded") === "true",
			ipCountry: field("ip_country"),
			referrer: field("referrer"),
			canContact: field("can_contact") !== "false",
			saleId: field("sale_id"),
			saleTimestamp: field("sale_timestamp"),
		})
		.pipe(Effect.mapError(() => new TextApiError({ status: 502, message: "Couldn't post" })));

	return new Response("OK");
});
