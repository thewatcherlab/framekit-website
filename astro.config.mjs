// @ts-check
import { defineConfig, envField } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
	site: 'https://framekit.thewatcherlab.com',
	adapter: cloudflare(),
	env: {
		schema: {
			RESEND_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
			DISCORD_WEBHOOK_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
			GUMROAD_PING_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
			GUMROAD_SELLER_ID: envField.string({ context: 'server', access: 'secret', optional: true }),
			DISCORD_SALES_WEBHOOK_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
			// Who sends the report email. Its domain (framekit.thewatcherlab.com) must be verified in Resend.
			REPORT_FROM: envField.string({
				context: 'server',
				access: 'public',
				default: 'FrameKit Bug Reports <bugs@framekit.thewatcherlab.com>',
			}),
			REPORT_TO: envField.string({ context: 'server', access: 'secret', optional: true }),
		},
	},
	vite: {
		plugins: [tailwindcss()],
	},
});
