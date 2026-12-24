import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Office/PDF and database libraries are loaded from node_modules at runtime rather than bundled.
  experimental: {
    // proxy.ts buffers request bodies; uploads above this arrive cut short. Keep in step with app/api/extract.
    proxyClientMaxBodySize: '50mb',
  },
  serverExternalPackages:['exceljs', 'pptxgenjs', 'docx', 'mammoth', 'unpdf', '@electric-sql/pglite', '@electric-sql/pglite-pgvector', '@electric-sql/pglite-socket', 'pg'],
};

export default nextConfig;
