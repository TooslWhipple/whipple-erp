"use client";

import { SectionCard } from "@/components/shared";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatNumero } from "@/nucleo/formato";
import type { IdModulo } from "@/nucleo/modulos/tipos";

import type { ModuloMatriz } from "./agregados";

const ETIQUETA_ACCION: Record<string, string> = {
  "ver-equipo": "ver equipo",
  "editar-metas": "editar metas",
};

function etiquetaDeAccion(accion: string): string {
  return ETIQUETA_ACCION[accion] ?? accion;
}

/**
 * Matriz de permisos: una tarjeta por módulo activo con una fila por recurso y
 * una columna por acción. La celda queda vacía donde la acción no existe.
 */
export function MatrizPermisos({
  modulos,
  soloLectura,
  onAlternarPermiso,
  onAlternarRecurso,
  onAlternarModulo,
}: {
  modulos: readonly ModuloMatriz[];
  soloLectura: boolean;
  onAlternarPermiso: (codigo: string, marcado: boolean) => void;
  onAlternarRecurso: (modulo: IdModulo, recursoId: string, marcado: boolean) => void;
  onAlternarModulo: (modulo: IdModulo, marcado: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      {modulos.map((modulo) => (
        <SectionCard
          key={modulo.id}
          titulo={modulo.nombre}
          sinPadding
          extra={
            <>
              <span className="text-xs text-texto-secundario tabular-nums">
                {formatNumero(modulo.marcados)} de {formatNumero(modulo.total)} permisos
              </span>
              <Checkbox
                aria-label={`Todo el módulo ${modulo.nombre}`}
                disabled={soloLectura}
                checked={modulo.marcados === modulo.total}
                indeterminate={modulo.marcados > 0 && modulo.marcados < modulo.total}
                onCheckedChange={(marcado) => onAlternarModulo(modulo.id, marcado)}
              />
            </>
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pantalla</TableHead>
                {modulo.acciones.map((accion) => (
                  <TableHead key={accion} className="text-center">
                    {etiquetaDeAccion(accion)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {modulo.recursos.map((recurso) => {
                const marcadas = recurso.celdas.filter((celda) => celda.marcada).length;
                return (
                  <TableRow key={recurso.id}>
                    <TableCell>
                      <span className="flex items-center gap-2 font-medium text-texto">
                        <Checkbox
                          aria-label={`Todo ${recurso.etiqueta}`}
                          disabled={soloLectura}
                          checked={marcadas === recurso.celdas.length}
                          indeterminate={marcadas > 0 && marcadas < recurso.celdas.length}
                          onCheckedChange={(marcado) =>
                            onAlternarRecurso(modulo.id, recurso.id, marcado)
                          }
                        />
                        {recurso.etiqueta}
                      </span>
                    </TableCell>
                    {modulo.acciones.map((accion) => {
                      const celda = recurso.celdas.find((c) => c.accion === accion);
                      return (
                        <TableCell key={accion} className="text-center">
                          {celda ? (
                            <span className="inline-flex">
                              <Checkbox
                                aria-label={`${etiquetaDeAccion(accion)} en ${recurso.etiqueta}`}
                                disabled={soloLectura}
                                checked={celda.marcada}
                                onCheckedChange={(marcado) =>
                                  onAlternarPermiso(celda.codigo, marcado)
                                }
                              />
                            </span>
                          ) : null}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </SectionCard>
      ))}
    </div>
  );
}
