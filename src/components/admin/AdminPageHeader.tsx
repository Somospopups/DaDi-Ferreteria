import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

type AdminPageHeaderProps = {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  backHref?: string;
  backLabel?: string;
  className?: string;
};

/** Encabezado compartido del panel: título/descripción a la izquierda y acciones a la derecha. */
export default function AdminPageHeader({
  title,
  description,
  icon,
  actions,
  backHref,
  backLabel = "Volver",
  className = "",
}: AdminPageHeaderProps) {
  return (
    <header className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-gray-900">
          {icon && <span className="shrink-0 text-brand">{icon}</span>}
          <span>{title}</span>
        </h2>
        {description && <p className="mt-0.5 text-sm text-gray-500">{description}</p>}
      </div>
      {(actions || backHref) && (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
          {actions}
          {backHref && (
            <Link href={backHref} className="btn-outline inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold">
              <ArrowLeft className="h-4 w-4" /> {backLabel}
            </Link>
          )}
        </div>
      )}
    </header>
  );
}
