import type { APIRoute } from "astro";
import { handleReportFileGet } from "../../../../lib/handlers";
import { runApiRoute } from "../../../../lib/runtime";

export const prerender = false;

export const GET: APIRoute = ({ params, request }) => runApiRoute(handleReportFileGet(params.key ?? "", request));
