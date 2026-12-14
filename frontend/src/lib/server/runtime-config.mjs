function isDatabaseOrigin(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const usesAllowedProtocol = url.protocol === 'https:' || (url.protocol === 'http:' && isLoopback);
    return usesAllowedProtocol && url.pathname === '/' && !url.username && !url.password &&
      !url.search && !url.hash;
  } catch {
    return false;
  }
}

function isPublicKey(value) {
  if (!value) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true;

  // Recognize legacy anon keys without treating their contents as verified identity.
  const token = value.split('.');
  if (token.length !== 3 || !token.every(part => /^[A-Za-z0-9_-]+$/.test(part))) return false;
  try {
    return JSON.parse(Buffer.from(token[1], 'base64url').toString('utf8'))?.role === 'anon';
  } catch {
    return false;
  }
}

export function resolveRuntimeConfig(env = process.env) {
  const mode = env.SHELTER_OS_MODE ?? 'demo';
  if (mode === 'demo') return { mode, configured: true };
  if (mode !== 'workspace') return { mode: 'invalid', configured: false };

  return {
    mode,
    configured: isDatabaseOrigin(env.NEXT_PUBLIC_SUPABASE_URL) &&
      isPublicKey(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  };
}
