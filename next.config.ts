import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server Actions origin allowlist: localhost + the sandbox preview proxy (https://<port>-<id>.e2b.app)
  experimental: {
    serverActions: {
      allowedOrigins: ["localhost:3000", "*.e2b.app"],
    },
  },
  // pdfkit y qrcode leen archivos propios (fuentes, AFM): que webpack no los empaquete
  serverExternalPackages: ["pdfkit", "qrcode"],
  // pdfkit 0.21 carga sus fuentes estándar (Helvetica, etc.) con require dinámico
  // (./standard-fonts/*.cjs) → el trazado de archivos de Vercel no las detecta y el
  // PDF da 500 en producción. Las incluimos a mano en el paquete de las funciones.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/pdfkit/js/standard-fonts/**", "./node_modules/pdfkit/js/data/**"],
  },
};

export default nextConfig;
