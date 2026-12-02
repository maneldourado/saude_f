/** @type {import('next').NextConfig} */
const nextConfig = {
  // ========== CONFIGURAÇÕES PARA ELECTRON ==========
  output: 'standalone',
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  trailingSlash: false,

  // ========== OTIMIZAÇÃO DE IMAGENS ==========
  images: {
    unoptimized: true,
    domains: ['localhost'],
  },

  // ========== IGNORAR ERROS DE LINT E TYPESCRIPT DURANTE BUILD ==========
  eslint: {
    // 🔥 IGNORA TODOS OS ERROS DO ESLINT DURANTE O BUILD
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },

  // ========== HEADERS DE SEGURANÇA E CACHE ==========
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000',
          },
        ],
      },
      // 🔥 HEADERS PARA FORÇAR ATUALIZAÇÃO DO FAVICON
      {
        source: '/favicon.ico',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
        ],
      },
      {
        source: '/favicon-v2.ico',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
        ],
      },
      {
        source: '/favicon.png',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
        ],
      },
    ];
  },

  // ========== WEBPACK ==========
  webpack: (config, { isServer }) => {
    // Ignorar a pasta electron no build do Next.js
    config.watchOptions = {
      ignored: ['**/node_modules', '**/electron/**'],
    };

    return config;
  },
};

module.exports = nextConfig;
