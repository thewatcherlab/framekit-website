import { Context, DateTime, Effect, Schema } from "effect";
import { frame } from "../config/frame";

const { videoBytes, partBytes } = frame.reportLimits;
export const MAX_UPLOAD_PARTS = Math.ceil(videoBytes / partBytes);

const REPORT_KEY_PATTERN = /^reports\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]{36}\/[^/]{1,100}$/;

export const ReportKey = Schema.String.check(Schema.isPattern(REPORT_KEY_PATTERN)).pipe(Schema.brand("ReportKey"));
export type ReportKey = typeof ReportKey.Type;

export const isReportKey = Schema.is(ReportKey);
export const decodeReportKey = Schema.decodeUnknownEffect(ReportKey);
const decodeReportKeySync = Schema.decodeUnknownSync(ReportKey);

export const ReportTitle = Schema.Trim.check(Schema.isBetweenLength(1, 120));
export const ReportEmail = Schema.Trim.check(
	Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
	Schema.isMaxLength(254),
);
export const ReportDescription = Schema.Trim.check(Schema.isBetweenLength(1, 5000));

export const UploadVideoMeta = Schema.Struct({
	name: Schema.String,
	type: Schema.String.check(Schema.isPattern(/^video\//)),
});

export const UploadVideoSize = Schema.Finite.check(
	Schema.isGreaterThan(0),
	Schema.isLessThanOrEqualTo(videoBytes),
);

export const UploadRef = Schema.Struct({
	key: ReportKey,
	uploadId: Schema.String,
});

export const UploadPart = Schema.Struct({
	partNumber: Schema.Finite,
	etag: Schema.String,
});

export const UploadParts = Schema.Array(UploadPart).check(Schema.isBetweenLength(1, MAX_UPLOAD_PARTS));

export const UploadPutParams = Schema.Struct({
	key: ReportKey,
	uploadId: Schema.String,
	part: Schema.FiniteFromString.check(Schema.isInt(), Schema.isBetween({ minimum: 1, maximum: MAX_UPLOAD_PARTS })),
});

export const UploadPartLength = Schema.FiniteFromString.check(
	Schema.isGreaterThan(0),
	Schema.isLessThanOrEqualTo(partBytes),
);

export const decodeReportTitle = Schema.decodeUnknownEffect(ReportTitle);
export const decodeReportEmail = Schema.decodeUnknownEffect(ReportEmail);
export const decodeReportDescription = Schema.decodeUnknownEffect(ReportDescription);
export const decodeUploadVideoMeta = Schema.decodeUnknownEffect(UploadVideoMeta);
export const decodeUploadVideoSize = Schema.decodeUnknownEffect(UploadVideoSize);
export const decodeUploadRef = Schema.decodeUnknownEffect(UploadRef);
export const decodeUploadParts = Schema.decodeUnknownEffect(UploadParts);
export const decodeUploadPutParams = Schema.decodeUnknownEffect(UploadPutParams);
export const decodeUploadPartLength = Schema.decodeUnknownEffect(UploadPartLength);

export class JsonApiError extends Schema.TaggedError<JsonApiError>()("JsonApiError", {
	status: Schema.Int,
	error: Schema.String,
}) {}

export class TextApiError extends Schema.TaggedError<TextApiError>()("TextApiError", {
	status: Schema.Int,
	message: Schema.String,
}) {}

export class RateLimitExceeded extends Schema.TaggedError<RateLimitExceeded>()("RateLimitExceeded", {
	prefix: Schema.Literals(["report", "upload"]),
}) {}

export class StorageError extends Schema.TaggedError<StorageError>()("StorageError", {
	operation: Schema.String,
	cause: Schema.Defect(),
}) {}

export class DeliveryError extends Schema.TaggedError<DeliveryError>()("DeliveryError", {
	channel: Schema.Literals(["resend", "discord"]),
	status: Schema.optional(Schema.Int),
	detail: Schema.String,
}) {}

export class ReportStorage extends Context.Service<
	ReportStorage,
	{
		head(key: ReportKey): Effect.Effect<R2Object | null, StorageError>;
		get(key: ReportKey, options: R2GetOptions): Effect.Effect<R2Object | R2ObjectBody | null, StorageError>;
		delete(key: ReportKey): Effect.Effect<void, StorageError>;
		createMultipartUpload(key: ReportKey, options: R2MultipartOptions): Effect.Effect<R2MultipartUpload, StorageError>;
		resumeMultipartUpload(key: ReportKey, uploadId: string): Effect.Effect<R2MultipartUpload>;
	}
>()("framekit/lib/ReportStorage") {}

export class RateLimiter extends Context.Service<
	RateLimiter,
	{
		limit(request: Request, prefix: "report" | "upload"): Effect.Effect<void, RateLimitExceeded | StorageError>;
	}
>()("framekit/lib/RateLimiter") {}

export const json = (status: number, body: Record<string, unknown>) =>
	new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const size = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export const safeName = (name: string, fallback: string) =>
	name
		.replace(/[\u0000-\u001f\u007f/\\"]/g, "")
		.trim()
		.slice(-100) || fallback;

export const newReportKey = Effect.fnUntraced(function* (filename: string) {
	const now = yield* DateTime.now;
	const date = DateTime.formatIsoDateUtc(now);
	return decodeReportKeySync(`reports/${date}/${crypto.randomUUID()}/${safeName(filename, "video")}`);
});
