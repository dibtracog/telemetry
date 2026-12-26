import type { NextConfig } from 'next';

// The browser itself refuses to load or send anything outside this app.
const policy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: ['127.0.0.1'],
  headers: async () =>
    process.env.NODE_ENV === 'production'
      ? [
          {
            source: '/:path*',
            headers: [
              { key: 'Content-Security-Policy', value: policy },
              { key: 'Referrer-Policy', value: 'no-referrer' },
              { key: 'X-Content-Type-Options', value: 'nosniff' },
            ],
          },
        ]
      : [],
};

export default config;
