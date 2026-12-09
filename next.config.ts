import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://*.supabase.co";
const wsOrigin = supabaseOrigin.replace(/^http/, "ws");

// Política de segurança de conteúdo (CSP). Se você adicionar script, imagem ou fonte de outro
// domínio, libere o domínio aqui, senão o navegador bloqueia.
const csp = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' só permite compilar WebAssembly (o motor de layout do PDF do contrato); não libera eval de JS
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseOrigin}`,
  "font-src 'self'",
  // data: para o WebAssembly embutido do gerador de PDF (carregado com fetch de um data: URL)
  `connect-src 'self' data: ${supabaseOrigin} ${wsOrigin}`,
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" }, // painel privado: fora do Google
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/icones-3d/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] },
    ];
  },
  experimental: {
    // Executa loaders do Turbopack (como @tailwindcss/turbopack) em worker threads em vez de
    // processos filhos via socket local, evitando falha em ambientes de build restritos (ex.: Hostinger).
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
