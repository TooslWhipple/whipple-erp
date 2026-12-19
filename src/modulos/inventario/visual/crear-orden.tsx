"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { CampoFormulario, MoneyAmount, SelectorBuscable } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Proveedor } from "@/modulos/catalogos";
import { useMutacion } from "@/nucleo/datos/hooks";

import { importeDeReposicion } from "../dominio/reposicion";
import type { SolicitudDeReposicion } from "../dominio/tipos";
import { ordenarReposicion } from "./ordenar-reposicion";

/**
 * «Crear orden de compra» de una solicitud autorizada: elige el proveedor y
 * crea la orden con las partidas y el costo de la solicitud (decisión 12).
 */
export function DialogoCrearOrden({
  abierto,
  onAbiertoChange,
  solicitud,
  proveedores,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  solicitud: SolicitudDeReposicion;
  proveedores: readonly Proveedor[];
}) {
  const router = useRouter();
  const [proveedorId, setProveedorId] = useState<string | undefined>(undefined);
  const crear = useMutacion({
    ejecutar: (id: string) => ordenarReposicion(solicitud.id, id),
    exito: (orden) => `Se creó la orden ${orden.folio}.`,
  });
  const opciones = proveedores
    .filter((p) => p.activo && !p.esContratista)
    .map((p) => ({ valor: p.id, etiqueta: p.nombre, descripcion: p.rfc }));

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => {
        if (abrir) setProveedorId(undefined);
        onAbiertoChange(abrir);
      }}
    >
      <DialogContent ancho="md">
        <DialogHeader>
          <DialogTitle>Crear orden de compra de {solicitud.folio}</DialogTitle>
          <DialogDescription>
            La orden lleva las partidas y los costos autorizados y se entrega en el
            almacén de la solicitud.
          </DialogDescription>
        </DialogHeader>
        <p className="flex justify-between text-sm">
          <span className="text-texto-secundario">
            {solicitud.partidas.length} partidas, importe sin IVA
          </span>
          <MoneyAmount valor={importeDeReposicion(solicitud.partidas)} />
        </p>
        <CampoFormulario
          etiqueta="Proveedor"
          htmlFor="orden-sugerida-proveedor"
          requerido
        >
          <SelectorBuscable
            id="orden-sugerida-proveedor"
            opciones={opciones}
            valor={proveedorId}
            marcador="Buscar proveedor"
            onChange={setProveedorId}
          />
        </CampoFormulario>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAbiertoChange(false)}>
            Volver
          </Button>
          <Button
            disabled={!proveedorId || crear.pendiente}
            onClick={async () => {
              if (!proveedorId) return;
              const resultado = await crear.ejecutar(proveedorId);
              if (resultado.ok) {
                onAbiertoChange(false);
                router.push(`/compras/ordenes/${resultado.salida.id}`);
              }
            }}
          >
            Crear orden
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
