import type { APIRoute } from "astro";
import { handleUploadPost, handleUploadPut } from "../../../lib/handlers";
import { runApiRoute } from "../../../lib/runtime";

export const prerender = false;

export const POST: APIRoute = ({ request, url }) => runApiRoute(handleUploadPost(request, url));

export const PUT: APIRoute = ({ request, url }) => runApiRoute(handleUploadPut(request, url));
