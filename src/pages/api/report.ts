import type { APIRoute } from "astro";
import { DISCORD_WEBHOOK_URL, REPORT_FROM, REPORT_TO, RESEND_API_KEY } from "astro:env/server";
import { handleReportPost } from "../../lib/handlers";
import { runApiRoute } from "../../lib/runtime";

export const prerender = false;

export const POST: APIRoute = ({ request, url }) =>
	runApiRoute(
		handleReportPost(request, url, {
			resendApiKey: RESEND_API_KEY,
			reportFrom: REPORT_FROM,
			reportTo: REPORT_TO,
			discordWebhookUrl: DISCORD_WEBHOOK_URL,
		}),
	);
