const email = "framekit@thewatcherlab.com";
const repo = "https://github.com/thewatcherlab/framekit";

export const frame = {
	name: "FrameKit",
	version: "1.0.0",
	description: "Menu bar screenshots, scrolling captures, and screen recordings. Edit and export on your Mac.",
	email,
	repo,
	checkout: "https://buy.polar.sh/polar_cl_r67y8oNHQ0kHyx0WE3wiwmtVvQtkNKO1h2viW2kby5r",
	requirement: "macOS 26 or later",
	price: "Pay what you want",
	reportEndpoint: "/api/report",
	/**
	 * Limits the bug report form checks before sending, and the API checks again.
	 * Images travel as email attachments through Resend, which caps an email at 40 MB once
	 * they're base64-encoded (a third bigger), and the Worker has 128 MB of memory, so images
	 * together stay at 20 MB (imageTotalBytes). Videos go to R2 instead, in parts of partBytes
	 * (R2 wants every part but the last the same size, and at least 5 MB), and the email links
	 * to them.
	 */
	reportLimits: {
		files: 5,
		imageBytes: 10 * 1024 * 1024,
		imageTotalBytes: 20 * 1024 * 1024,
		videoBytes: 200 * 1024 * 1024,
		partBytes: 10 * 1024 * 1024,
	},
} as const;

export const faqs: { q: string; a: string; href?: string; link?: string }[] = [
	{
		q: "How much does FrameKit cost?",
		a: "FrameKit is pay what you want on Polar. Enter $0 to download the full app for free, or pay any amount you think is fair to support development. Every feature and Sparkle update is included with no subscription.",
	},
	{
		q: "How do I download and update FrameKit?",
		a: "After checkout on Polar, your Mac zip arrives in your receipt email. Unzip it, drag FrameKit to Applications, and future updates install automatically through Sparkle.",
		href: "/download",
		link: "Install guide",
	},
	{
		q: "Which version of macOS do I need?",
		a: "FrameKit runs on macOS 26 or later and is built natively for Mac.",
	},
	{
		q: "Why does FrameKit ask for macOS permissions?",
		a: "FrameKit requests each permission only the first time you use a feature that needs it. Screen Recording captures your display, Accessibility powers Auto-Scroll and automatic password masks, Camera and Mic record video and audio, and Speech Recognition generates on-device captions.",
	},
	{
		q: "Where are my screenshots and recordings saved?",
		a: "Captures save locally to your chosen folder, Desktop by default, and appear in Capture History. A floating preview lets you copy, drag, save, edit, or share right after each shot.",
	},
	{
		q: "Can I capture an entire scrolling web page?",
		a: "Yes. Scrolling capture stitches long pages into a single image as you scroll, or scrolls vertically and horizontally for you with Auto-Scroll and a live preview.",
	},
	{
		q: "Does the teleprompter appear in my screen recording?",
		a: "No. Your script floats beneath the MacBook notch or in the center of your screen while you record and stays hidden from the exported video.",
	},
	{
		q: "Will my passwords or emails show up in recordings?",
		a: "No. Recorder Studio detects where you typed into email and password fields and masks them automatically, and you can add custom masks anywhere else on screen.",
	},
	{
		q: "Can I share captures with a link from my own cloud?",
		a: "Yes. Connect your own Cloudflare R2 or S3-compatible bucket to upload captures and create optional password-protected share links. Your bucket keys stay in macOS Keychain.",
	},
	{
		q: "Does FrameKit collect telemetry or analytics?",
		a: "No. FrameKit collects zero telemetry, analytics, or crash tracking, and never requires an account.",
		href: "/privacy",
		link: "Read the privacy policy",
	},
	{
		q: "How do I report a bug or request a feature?",
		a: "Send a quick note with what happened, your macOS version, and optional screenshots or screen recordings.",
		href: "/report",
		link: "Report a bug",
	},
];

export const changelog: {
	version: string;
	date: string;
	description: string;
	features?: { title: string; items: string[] }[];
}[] = [
	{
		version: "1.0.0",
		date: "16 Nov 2026",
		description: "Password-protected share links, a new welcome flow, and a reorganised menu and Settings.",
		features: [
			{
				title: "Cloud",
				items: [
					"Share links can be protected with a password.",
					"The Cloud pane in Settings has a setup switch and titled sections.",
					"FrameKit no longer asks for the Keychain when it only checks whether Cloud is set up.",
				],
			},
			{
				title: "Welcome",
				items: [
					"An animated intro plays before the permissions page.",
					"A shortcut guide is the welcome window's second page.",
					"Every page has the same header style, step dots and its own scene.",
				],
			},
			{
				title: "Menu and Settings",
				items: [
					"The menu bar menu is grouped into sections and submenus, with an icon on every item.",
					"Settings has one pane per job, with Back and Forward in the header.",
					"Capture History has Back and Forward in its header and coloured icon tiles in its sidebar.",
				],
			},
			{
				title: "Recording and Studio",
				items: [
					"A recorded window stays still while its menus are open.",
					"Motion blur is off by default in Studio.",
					"The camera preview in Studio is sized from the screen track.",
				],
			},
		],
	},
	{
		version: "0.2.1",
		date: "14 Nov 2026",
		description: "Safer release signing, and separate Production and Preview update channels.",
		features: [
			{
				title: "Updates",
				items: [
					"Choose Production or Preview in Settings ▸ Updates. Preview follows main; Production follows tagged releases.",
					"Release builds reject bad Developer ID certificates earlier, so a bad secret fails in CI instead of midway through notarization.",
				],
			},
		],
	},
	{
		version: "0.2.0",
		date: "14 Nov 2026",
		description: "Sparkle auto-updates, agents that can drive FrameKit, Studio polish, and a clearer Settings layout.",
		features: [
			{
				title: "Updates",
				items: [
					"FrameKit checks for updates over Sparkle. Tagged releases publish a notarized build automatically.",
				],
			},
			{
				title: "Agents",
				items: [
					"Coding agents can plan and record a Walkthrough over MCP, and edit the recording open in Studio.",
					"An Agents pane in Settings installs the MCP config for Cursor, Claude Code, and Codex.",
				],
			},
			{
				title: "Studio and editor",
				items: [
					"Studio keeps edits per recording, with stronger auto-zoom after an early save.",
					"Framed screenshots can use 3D placement. App and menu bar icons are refreshed.",
				],
			},
			{
				title: "Capture",
				items: [
					"Scrolling capture stitches more reliably, with a live preview and a dimmed overlay while you scroll.",
				],
			},
		],
	},
	{
		version: "0.1",
		date: "25 Oct 2026",
		description: "First beta. Menu bar screenshots and screen recorder. Markup editor and Recorder Studio.",
		features: [
			{
				title: "Screenshots",
				items: [
					"Capture an area, a window or the full screen, on a timer, or repeat the last area.",
					"Drag an area at a fixed aspect ratio: 1:1, 4:3, 3:2, 16:9, 9:16, 4:5 or 3:4.",
					"Scrolling capture stitches a long page into one image, or scrolls it for you with Auto-Scroll.",
					"Copy text from anywhere on the screen.",
					"A keyboard shortcut for every capture.",
				],
			},
			{
				title: "Markup editor",
				items: [
					"Arrows, rectangles, ellipses, pen, text, highlights and numbered steps.",
					"Spotlight to draw the eye, redact to hide details, and crop.",
					"A wallpaper, gradient or solid background with padding and a shadow.",
				],
			},
			{
				title: "Screen recording",
				items: [
					"Record an area, a window or the full screen.",
					"Camera, microphone and system audio, with a countdown and a cursor highlight.",
					"The capture bar stays open and follows the mouse to whichever screen it's on.",
					"The camera bubble shows while you record but stays out of the recording.",
					"A teleprompter under the notch, or in the middle of the screen, that's never recorded.",
				],
			},
			{
				title: "Studio",
				items: [
					"Zooms placed for you from your clicks, or by hand, with a picker for where each one points.",
					"Cursor smoothing, click sounds and cursor trails: Liquid, Fluid, Ripple and Splash.",
					"Camera layouts: overlay, cutout, split screen or camera only, with size and edge spacing.",
					"Size presets that fill the frame on recordings without a camera.",
					"Email and password fields masked automatically, plus masks of your own.",
					"Captions transcribed on your Mac, with a choice of language and audio source.",
					"A timeline to split and trim, with Trim Start and Trim End, and mute, volume and hide on each track.",
					"Presets to reuse a look in one click.",
					"Export to MP4 (H.264 or HEVC), GIF or animated WebP.",
				],
			},
			{
				title: "Everything else",
				items: [
					"A floating preview after each capture to copy, save, drag or edit it, or copy its link.",
					"Capture History with every screenshot and recording, grouped by day.",
					"Upload to your own Cloudflare R2 or any S3-compatible bucket, with your keys in the Keychain.",
				],
			},
		],
	},
];
