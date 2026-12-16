import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La seccion "Tiendas" se retiro del sitio (v21): los links viejos van a Inicio
  async redirects() {
    return [
      { source: "/tiendas", destination: "/", permanent: false },
      { source: "/tiendas/:slug", destination: "/productos", permanent: false },
      { source: "/admin/stores", destination: "/admin", permanent: false },
    ];
  },
  // Server Actions origin allowlist: localhost + the sandbox preview proxy (https://<port>-<id>.e2b.app)
  experimental: {
    serverActions: {
      allowedOrigins: ["localhost:3000", "*.e2b.app"],
    },
  },
  // pdfkit y qrcode leen archivos propios (fuentes, AFM): que webpack no los empaquete
  // @libsql/client y libsql traen binarios nativos (v24: base en Turso): tampoco se empaquetan
  // transformers/onnx/sharp: binarios nativos para búsqueda por imagen local (costo $0)
  serverExternalPackages: ["pdfkit", "qrcode", "@libsql/client", "libsql", "@huggingface/transformers", "onnxruntime-node", "sharp"],
  // pdfkit 0.21 carga sus fuentes estǭndar (Helvetica, etc.) con require dinǭmico
  // (./standard-fonts/*.cjs) ��' el trazado de archivos de Vercel no las detecta y el
  // PDF da 500 en producci��n. Las incluimos a mano en el paquete de las funciones.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/pdfkit/js/standard-fonts/**", "./node_modules/pdfkit/js/data/**"],
  },
};

export default nextConfig;
