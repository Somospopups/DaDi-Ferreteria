"use client";

import { Printer } from "lucide-react";

export default function PrintButton() {
  return (
    <button onClick={() => window.print()} className="btn-primary gap-2 px-4 py-2 text-sm">
      <Printer className="h-4 w-4" /> Imprimir / Guardar PDF
    </button>
  );
}
