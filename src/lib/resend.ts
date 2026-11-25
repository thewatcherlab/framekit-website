import { Context, Effect, Layer } from "effect";
import { Base64 } from "effect/encoding";
import { HttpClient, HttpClientRequest } from "effect/http";
import { frame } from "../config/frame";
import { DeliveryError, safeName, size } from "./report";

export type ResendConfig = {
	readonly apiKey: string;
	readonly from: string;
	readonly to: string;
};

export type ReportForEmail = {
	readonly title: string;
	readonly email: string;
	readonly description: string;
	readonly userAgent: string;
	readonly images: ReadonlyArray<File>;
	readonly videos: ReadonlyArray<{ readonly name: string; readonly bytes: number; readonly link: string }>;
};

const escapeHtml = (text: string) =>
	text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export class ResendMailer extends Context.Service<
	ResendMailer,
	{
		sendBugReport(config: ResendConfig, report: ReportForEmail): Effect.Effect<void, DeliveryError>;
	}
>()("framekit/lib/ResendMailer") {
	static readonly layer = Layer.effect(
		ResendMailer,
		Effect.gen(function* () {
			const client = yield* HttpClient.HttpClient;

			const sendBugReport = Effect.fn("ResendMailer.sendBugReport")(function* (
				config: ResendConfig,
				report: ReportForEmail,
			) {
				const attachments = yield* Effect.forEach(
					report.images,
					(image, index) =>
						Effect.tryPromise({
							try: () => image.arrayBuffer(),
							catch: (cause) => new DeliveryError({ channel: "resend", detail: String(cause) }),
						}).pipe(
							Effect.map((buffer) => ({
								filename: safeName(image.name, `image-${index + 1}`),
								content: Base64.encode(new Uint8Array(buffer)),
							})),
						),
					{ concurrency: "unbounded" },
				);

				const imageLines = report.images.map((image, index) => `${attachments[index].filename} (${size(image.size)})`);

				const text = [
					`From: ${report.email}`,
					`Browser: ${report.userAgent}`,
					"",
					report.description,
					"",
					report.images.length ? `Attached images:\n${imageLines.join("\n")}` : "No images.",
					"",
					report.videos.length
						? `Videos:\n${report.videos.map((v) => `${v.name} (${size(v.bytes)}): ${v.link}`).join("\n")}`
						: "No videos.",
				].join("\n");

				const meta = "margin:16px 0 0;font:13px system-ui,sans-serif;color:#57534e";
				const html = `
		<h2 style="margin:0 0 12px;font:600 18px system-ui,sans-serif">${escapeHtml(report.title)}</h2>
		<p style="margin:0 0 4px;font:14px system-ui,sans-serif;color:#57534e">From: <a href="mailto:${escapeHtml(report.email)}">${escapeHtml(report.email)}</a></p>
		<p style="margin:0 0 16px;font:12px system-ui,sans-serif;color:#78716c">${escapeHtml(report.userAgent)}</p>
		<div style="white-space:pre-wrap;font:15px/1.5 system-ui,sans-serif;color:#1c1917">${escapeHtml(report.description)}</div>
		${report.images.length ? `<p style="${meta}">Attached images: ${imageLines.map(escapeHtml).join(", ")}</p>` : ""}
		${
			report.videos.length
				? `<p style="${meta}">Videos:</p><ul style="margin:4px 0 0;padding-left:20px;font:14px system-ui,sans-serif">${report.videos
						.map((v) => `<li><a href="${escapeHtml(v.link)}">${escapeHtml(v.name)}</a> (${size(v.bytes)})</li>`)
						.join("")}</ul>`
				: ""
		}`;

				const request = HttpClientRequest.post("https://api.resend.com/emails").pipe(
					HttpClientRequest.bearerToken(config.apiKey),
					HttpClientRequest.bodyJsonUnsafe({
						from: config.from,
						to: [config.to],
						reply_to: report.email,
						subject: `[${frame.name} bug] ${report.title}`,
						text,
						html,
						attachments,
					}),
				);

				const response = yield* client.execute(request).pipe(
					Effect.mapError((cause) => new DeliveryError({ channel: "resend", detail: String(cause) })),
				);

				if (response.status < 200 || response.status >= 300) {
					const detail = yield* response.text.pipe(Effect.orElseSucceed(() => ""));
					yield* Effect.logError("Resend rejected the bug report", { status: response.status, detail });
					return yield* new DeliveryError({ channel: "resend", status: response.status, detail });
				}
			});

			return ResendMailer.of({ sendBugReport });
		}),
	);
}
