import { NextResponse } from 'next/server';
import { resolveRuntimeConfig } from './lib/server/runtime-config.mjs';

export function middleware(request) {
  const config = resolveRuntimeConfig();
  if (request.nextUrl.pathname === '/api/health' || config.mode === 'demo') {
    return NextResponse.next();
  }

  // Workspace routes stay closed until they have real identity and access checks.
  return new Response('Workspace access is unavailable.', {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export const config = {
  runtime: 'nodejs',
  matcher: ['/((?!_next/static/).*)'],
};
