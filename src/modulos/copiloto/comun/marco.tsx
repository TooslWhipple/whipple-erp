import type { ReactNode } from "react";

import { InsigniaDemostracion, PageHeader } from "@/components/shared";

/** Encabezado de un copiloto, con el aviso de que la IA es un servicio simulado. */
export function MarcoDelCopiloto({
  titulo,
  descripcion,
  acciones,
  children,
}: {
  titulo: string;
  descripcion: string;
  acciones?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <PageHeader
        titulo={titulo}
        descripcion={descripcion}
        acciones={
          <>
            <InsigniaDemostracion />
            {acciones}
          </>
        }
      />
      {children}
    </>
  );
}
