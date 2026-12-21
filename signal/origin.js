// The API and the standalone Socket.IO service must agree on one trusted
// browser origin. Never derive it from a request's Origin or Host header.
function frontendOrigin(env = process.env) {
  const value = env.FRONTEND_URL?.trim();
  const configured = value ? new URL(value) : null;
  const hosted = env.VERCEL && env.VERCEL_ENV !== 'development';
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(configured?.hostname);

  if (hosted && (!configured || local)) {
    // Production aliases are stable across deployments. Never point a preview
    // at production just because Vercel exposes the production URL there too.
    const domain = env.VERCEL_ENV === 'production' ? env.VERCEL_PROJECT_PRODUCTION_URL : env.VERCEL_URL;
    if (!domain) throw new Error('Set FRONTEND_URL to the public HTTPS origin of this deployment');
    return new URL('https://' + domain).origin;
  }

  if (
    !configured ||
    !['http:', 'https:'].includes(configured.protocol) ||
    configured.username ||
    configured.password ||
    configured.pathname !== '/' ||
    configured.search ||
    configured.hash ||
    (hosted && configured.protocol !== 'https:')
  ) {
    throw new Error('FRONTEND_URL must be a browser origin without a path');
  }
  return configured.origin;
}

module.exports = { frontendOrigin };
