import type { APIRoute } from "astro";
import {
	DISCORD_SALES_WEBHOOK_URL,
	DISCORD_WEBHOOK_URL,
	GUMROAD_PING_TOKEN,
	GUMROAD_SELLER_ID,
} from "astro:env/server";
import { handleGumroadPost } from "../../lib/handlers";
import { runApiRoute } from "../../lib/runtime";

export const prerender = false;

export const POST: APIRoute = ({ request, url }) =>
	runApiRoute(
		handleGumroadPost(request, url, {
			pingToken: GUMROAD_PING_TOKEN,
			sellerId: GUMROAD_SELLER_ID,
			salesWebhookUrl: DISCORD_SALES_WEBHOOK_URL,
			fallbackWebhookUrl: DISCORD_WEBHOOK_URL,
		}),
	);
