import { resolveRuntimeConfig } from '@/lib/server/runtime-config.mjs';

export const dynamic = 'force-dynamic';

export function GET() {
  const status = resolveRuntimeConfig();
  return Response.json(status, {
    status: status.configured ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
