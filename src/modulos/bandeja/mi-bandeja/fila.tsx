import type { ReactNode } from "react";
import Link from "next/link";

export function Fila({
  href,
  titulo,
  detalle,
  chip,
}: {
  href: string;
  titulo: string;
  detalle: string;
  chip: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-start justify-between gap-3 px-4 py-3 transition-colors duration-150 ease-salida hover:bg-superficie-hundida"
      >
        <span className="min-w-0 space-y-0.5">
          <span className="block truncate text-sm font-medium text-texto">{titulo}</span>
          <span className="block text-sm text-texto-secundario">{detalle}</span>
        </span>
        {chip}
      </Link>
    </li>
  );
}

export function Lista({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-borde">{children}</ul>;
}
