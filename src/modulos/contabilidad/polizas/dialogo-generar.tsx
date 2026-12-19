"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";

import { CampoFormulario } from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { repoCuentasPorCobrar, repoCuentasPorPagar } from "@/modulos/finanzas";
import { useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatCantidad, formatMesAnio } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoPolizas } from "../datos/repositorios";
import { generarPolizasDelMes } from "../datos/servicios";
import { sugerirPolizasDeCfdi } from "../datos/servicios-automaticas";
import { cfdiPorSugerirDelMes } from "../por-confirmar/agregados";
import type { OperacionesSinPoliza } from "./agregados";

/**
 * "Generar pólizas del mes": el mes se elige entre los generables
 * (`esMesGenerable`); dice cuántas operaciones hay sin póliza y cuántas
 * quedan fuera por estar en dólares, y avisa cuántas creó. Con la
 * contabilidad automática prendida, antes sugiere los CFDI como borradores
 * (sub-plan 09 del catálogo 88): ninguno se aplica sin confirmar, y no se
 * cuentan como operaciones sin póliza.
 */
export function DialogoGenerar({
  abierto,
  onAbiertoChange,
  meses,
  operacionesDe,
}: {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
  /** Meses generables, del más reciente al más antiguo. */
  meses: readonly string[];
  /** Operaciones sin póliza del mes elegido. */
  operacionesDe: (mes: string) => OperacionesSinPoliza;
}) {
  const { sucursalActivaId } = useSesion();
  const automatica = useSolucionActiva("contabilidad-automatica");
  const cuentasPorCobrar = useLista(repoCuentasPorCobrar);
  const cuentasPorPagar = useLista(repoCuentasPorPagar);
  const polizasTodas = useConsulta([repoPolizas.coleccion, "todas"], () =>
    repoPolizas.listarTodas(),
  );
  const [elegido, setElegido] = useState<string | null>(null);
  const mes = elegido !== null && meses.includes(elegido) ? elegido : (meses[0] ?? null);
  const cfdiPorSugerir =
    automatica && mes
      ? cfdiPorSugerirDelMes(
          cuentasPorCobrar.datos,
          cuentasPorPagar.datos,
          polizasTodas.datos ?? [],
          mes,
          hoy(),
        )
      : 0;
  const delMes = mes ? operacionesDe(mes) : null;
  const operaciones = delMes && {
    ...delMes,
    cantidad: Math.max(0, delMes.cantidad - cfdiPorSugerir),
  };

  const generar = useMutacion({
    ejecutar: async (mesElegido: string) => {
      const sugeridas = automatica ? (await sugerirPolizasDeCfdi()).length : 0;
      return { ...(await generarPolizasDelMes(mesElegido)), sugeridas };
    },
    exito: (salida) => {
      const creadas =
        salida.creadas === 0
          ? "No se creó ninguna póliza"
          : `Se ${salida.creadas === 1 ? "creó" : "crearon"} ${formatCantidad(salida.creadas, "póliza", "pólizas")}`;
      const fuera =
        salida.fueraPorMoneda > 0
          ? `; ${formatCantidad(salida.fueraPorMoneda, "operación quedó fuera", "operaciones quedaron fuera")} por estar en dólares`
          : "";
      const porConfirmar =
        salida.sugeridas > 0
          ? ` ${formatCantidad(salida.sugeridas, "CFDI quedó", "CFDI quedaron")} por confirmar en Pólizas por confirmar.`
          : "";
      return `${creadas}${fuera}.${porConfirmar}`;
    },
  });

  const items = Object.fromEntries(
    meses.map((opcion) => [opcion, formatMesAnio(opcion)]),
  );
  const sinSucursal = sucursalActivaId === null;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => !generar.pendiente && onAbiertoChange(abrir)}
    >
      <DialogContent ancho="sm">
        <DialogHeader>
          <DialogTitle>Generar pólizas del mes</DialogTitle>
          <DialogDescription>
            Crea una póliza aplicada por cada cuenta, cobro o pago de finanzas de la
            sucursal que todavía no tenga póliza.
          </DialogDescription>
        </DialogHeader>

        {meses.length === 0 ? (
          <p className="text-sm text-texto-secundario">
            No hay meses por generar: los anteriores ya están sembrados.
          </p>
        ) : (
          <div className="grid gap-4">
            <CampoFormulario
              etiqueta="Mes"
              htmlFor="generar-mes"
              ayuda="Los meses sembrados con datos de demostración no se generan."
            >
              <Select
                items={items}
                value={mes}
                onValueChange={(valor) =>
                  setElegido(valor === null ? null : String(valor))
                }
              >
                <SelectTrigger id="generar-mes" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {meses.map((opcion) => (
                    <SelectItem key={opcion} value={opcion}>
                      {formatMesAnio(opcion)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CampoFormulario>
            {operaciones?.aviso ? (
              <p role="alert" className="text-sm text-peligro">
                {operaciones.aviso}
              </p>
            ) : operaciones ? (
              <div className="rounded-lg border border-borde bg-superficie-hundida px-4 py-3 text-sm">
                <p className="text-texto">
                  {operaciones.cantidad === 0
                    ? "No hay operaciones sin póliza en este mes."
                    : `${formatCantidad(operaciones.cantidad, "operación", "operaciones")} sin póliza.`}
                </p>
                {cfdiPorSugerir > 0 ? (
                  <p className="mt-1 text-texto-secundario">
                    Además,{" "}
                    {formatCantidad(cfdiPorSugerir, "CFDI pasará", "CFDI pasarán")} a
                    Pólizas por confirmar como borrador.
                  </p>
                ) : null}
                {operaciones.fueraPorMoneda > 0 ? (
                  <p className="mt-1 text-texto-secundario">
                    {formatCantidad(
                      operaciones.fueraPorMoneda,
                      "queda fuera",
                      "quedan fuera",
                    )}{" "}
                    por estar en dólares: el catálogo es en pesos.
                  </p>
                ) : null}
              </div>
            ) : null}
            {sinSucursal ? (
              <p role="alert" className="text-sm text-peligro">
                Selecciona una sucursal para operar.
              </p>
            ) : null}
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            disabled={generar.pendiente}
            onClick={() => onAbiertoChange(false)}
          >
            Cancelar
          </Button>
          <Button
            disabled={
              generar.pendiente || sinSucursal || !mes || Boolean(operaciones?.aviso)
            }
            onClick={async () => {
              if (!mes) return;
              const resultado = await generar.ejecutar(mes);
              if (resultado.ok) onAbiertoChange(false);
            }}
          >
            <Sparkles aria-hidden />
            {generar.pendiente ? "Generando…" : "Generar pólizas"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
