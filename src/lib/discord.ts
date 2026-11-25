import { Context, DateTime, Effect, Layer } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { frame } from "../config/frame";
import { DeliveryError, size } from "./report";

export type ReportForDiscord = {
	readonly title: string;
	readonly email: string;
	readonly description: string;
	readonly userAgent: string;
	readonly images: ReadonlyArray<File>;
	readonly videos: ReadonlyArray<{ readonly name: string; readonly bytes: number; readonly link: string }>;
};

export type GumroadSaleForDiscord = {
	readonly productName: string;
	readonly email: string;
	readonly fullName: string;
	readonly cents: number;
	readonly currency: string;
	readonly isTest: boolean;
	readonly refunded: boolean;
	readonly ipCountry: string;
	readonly referrer: string;
	readonly canContact: boolean;
	readonly saleId: string;
	readonly saleTimestamp: string;
};

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export class DiscordWebhook extends Context.Service<
	DiscordWebhook,
	{
		postBugReport(webhookUrl: string, report: ReportForDiscord): Effect.Effect<void, DeliveryError>;
		postGumroadSale(webhookUrl: string, sale: GumroadSaleForDiscord): Effect.Effect<void, DeliveryError>;
	}
>()("framekit/lib/DiscordWebhook") {
	static readonly layer = Layer.effect(
		DiscordWebhook,
		Effect.gen(function* () {
			const client = yield* HttpClient.HttpClient;

			const send = Effect.fn("DiscordWebhook.send")(function* (
				request: HttpClientRequest.HttpClientRequest,
				label: string,
			) {
				const response = yield* client.execute(request).pipe(
					Effect.mapError((cause) => new DeliveryError({ channel: "discord", detail: String(cause) })),
				);
				if (response.status < 200 || response.status >= 300) {
					const detail = yield* response.text.pipe(Effect.orElseSucceed(() => ""));
					yield* Effect.logError(`Discord rejected ${label}`, { status: response.status, detail });
					return yield* new DeliveryError({ channel: "discord", status: response.status, detail });
				}
			});

			const postBugReport = Effect.fn("DiscordWebhook.postBugReport")(function* (
				webhookUrl: string,
				report: ReportForDiscord,
			) {
				const now = yield* DateTime.now;
				const fields = [
					{ name: "From", value: cut(report.email, 1024), inline: true },
					...(report.videos.length
						? [
								{
									name: report.videos.length === 1 ? "Video" : "Videos",
									value: cut(
										report.videos
											.map((v) => `[${v.name.replace(/[[\]]/g, "")}](${v.link}) (${size(v.bytes)})`)
											.join("\n"),
										1024,
									),
								},
							]
						: []),
					{ name: "Browser", value: cut(report.userAgent, 1024) },
				];

				const payload = {
					username: `${frame.name} Bug Reports`,
					allowed_mentions: { parse: [] },
					embeds: [
						{
							title: cut(report.title, 256),
							description: cut(report.description, 3000),
							color: 0x8b5cf6,
							fields,
							timestamp: DateTime.formatIso(now),
						},
					],
				};

				const body = new FormData();
				body.append("payload_json", JSON.stringify(payload));
				report.images.forEach((image, index) => body.append(`files[${index}]`, image, image.name || `image-${index + 1}`));

				yield* send(HttpClientRequest.post(webhookUrl).pipe(HttpClientRequest.bodyFormData(body)), "the bug report");
			});

			const postGumroadSale = Effect.fn("DiscordWebhook.postGumroadSale")(function* (
				webhookUrl: string,
				sale: GumroadSaleForDiscord,
			) {
				const now = yield* DateTime.now;
				const paid = sale.cents > 0;
				const fields = [
					{ name: "Email", value: cut(sale.email || "Not given", 1024), inline: true },
					...(sale.fullName ? [{ name: "Name", value: cut(sale.fullName, 1024), inline: true }] : []),
					{ name: "Paid", value: paid ? `${(sale.cents / 100).toFixed(2)} ${sale.currency}` : "Free", inline: true },
					...(sale.ipCountry ? [{ name: "Country", value: cut(sale.ipCountry, 1024), inline: true }] : []),
					...(sale.referrer ? [{ name: "Came from", value: cut(sale.referrer, 1024), inline: true }] : []),
					...(!sale.canContact ? [{ name: "Contact", value: "Opted out of emails", inline: true }] : []),
				];

				const payload = {
					username: "Gumroad",
					allowed_mentions: { parse: [] },
					embeds: [
						{
							title: cut(
								`${sale.isTest ? "[Test] " : ""}${sale.refunded ? "Refunded: " : ""}${paid ? "New sale" : "New download"}: ${sale.productName || "FrameKit"}`,
								256,
							),
							color: sale.refunded ? 0xef4444 : paid ? 0x22c55e : 0xff90e8,
							fields,
							footer: sale.saleId ? { text: `Sale ${cut(sale.saleId, 100)}` } : undefined,
							timestamp: sale.saleTimestamp || DateTime.formatIso(now),
						},
					],
				};

				yield* send(HttpClientRequest.post(webhookUrl).pipe(HttpClientRequest.bodyJsonUnsafe(payload)), "the Gumroad ping");
			});

			return DiscordWebhook.of({ postBugReport, postGumroadSale });
		}),
	);
}
