"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  CalendarCheck,
  CircleCheckBig,
  FileCheck2,
  Fingerprint,
  Scale,
} from "lucide-react";

import {
  DataTable,
  DialogoConfirmar,
  EmptyState,
  MotivoDeshabilitado,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatCantidad, formatNumero } from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import { DialogoPesaje } from "../corrales/dialogo-pesaje";
import { marcarRemision } from "../datos/servicios-cierre";
import {
  checklistDeCierre,
  DIAS_PARA_CIERRE,
  diasParaElFin,
  ETIQUETA_ESTADO_DE_PUNTO,
  porCerrar,
  puedeCerrarse,
  puntosEnEstado,
  tarjetasDeCierre,
  TONO_ESTADO_DE_PUNTO,
  type IdDePunto,
  type PuntoDelChecklist,
} from "../dominio/cierre";
import { diaDelCiclo } from "../dominio/parametros";
import { entradaDeMargen } from "../dominio/proyeccion";
import type {
  CicloDeEngorda,
  ConsumoDiario,
  Corral,
  ListaDePrecio,
  Pesaje,
} from "../dominio/tipos";
import { DialogoCierre } from "./dialogo-cierre";
import { DialogoIdDuplicado } from "./dialogo-id-duplicado";
import { TarjetaPorQue } from "./tarjeta";

const PERMISO_CERRAR = "ganaderia.cierre.cerrar";
const ID_MOTIVO_CERRAR = "cierre-motivo";

export interface DatosDeCierre {
  ciclos: readonly CicloDeEngorda[];
  corrales: readonly Corral[];
  pesajes: readonly Pesaje[];
  consumos: readonly ConsumoDiario[];
  listas: readonly ListaDePrecio[];
}

interface FilaPorCerrar {
  ciclo: CicloDeEngorda;
  corral: string;
  dia: number;
  /** "Vence en 3 días", "Vence hoy" o "Vencido hace 2 días". */
  vencimiento: string;
  checklist: PuntoDelChecklist[];
  rojos: number;
  ambar: number;
}

type Dialogo = "ticket" | "id-duplicado" | "remision" | "cierre";

function textoDeVencimiento(dias: number): string {
  if (dias > 0) return `Vence en ${formatCantidad(dias, "día", "días")}`;
  if (dias === 0) return "Vence hoy";
  return `Vencido hace ${formatCantidad(-dias, "día", "días")}`;
}

function filasPorCerrar(datos: DatosDeCierre, hoy: FechaISO): FilaPorCerrar[] {
  return porCerrar(datos.ciclos, hoy).map((ciclo) => {
    const checklist = checklistDeCierre(ciclo, datos.pesajes, datos.consumos, hoy);
    return {
      ciclo,
      corral:
        datos.corrales.find((c) => c.id === ciclo.corralId)?.clave ?? ciclo.corralId,
      dia: diaDelCiclo(ciclo, hoy),
      vencimiento: textoDeVencimiento(diasParaElFin(ciclo, hoy)),
      checklist,
      rojos: puntosEnEstado(checklist, "ROJO").length,
      ambar: puntosEnEstado(checklist, "AMBAR").length,
    };
  });
}

const COLUMNAS: ColumnDef<FilaPorCerrar>[] = [
  {
    id: "folio",
    header: "Folio",
    accessorFn: (f) => f.ciclo.folio,
    cell: ({ row }) => (
      <span className="font-mono whitespace-nowrap tabular-nums">
        {row.original.ciclo.folio}
      </span>
    ),
  },
  {
    id: "corral",
    header: "Corral",
    accessorFn: (f) => f.corral,
    cell: ({ row }) => (
      <span className="font-medium text-texto">{row.original.corral}</span>
    ),
  },
  {
    id: "dia",
    header: "Día del ciclo",
    accessorFn: (f) => f.dia,
    cell: ({ row }) => (
      <span className="flex flex-col">
        <span className="whitespace-nowrap tabular-nums">
          D{formatNumero(row.original.dia)} de{" "}
          {formatNumero(row.original.ciclo.diasDelCiclo)}
        </span>
        <span className="text-xs text-texto-secundario">{row.original.vencimiento}</span>
      </span>
    ),
  },
  {
    id: "rojos",
    header: "Rojos",
    accessorFn: (f) => f.rojos,
    cell: ({ row }) =>
      row.original.rojos > 0 ? (
        <StatusChip tono="rojo" etiqueta={formatNumero(row.original.rojos)} />
      ) : (
        <span className="text-texto-secundario">0</span>
      ),
    meta: { alinear: "derecha" },
  },
  {
    id: "ambar",
    header: "Ámbar",
    accessorFn: (f) => f.ambar,
    cell: ({ row }) =>
      row.original.ambar > 0 ? (
        <StatusChip tono="ambar" etiqueta={formatNumero(row.original.ambar)} />
      ) : (
        <span className="text-texto-secundario">0</span>
      ),
    meta: { alinear: "derecha" },
  },
];

/** Acción que resuelve un punto rojo desde la pantalla (decisión 6). */
const ACCION_DE_PUNTO: Partial<
  Record<IdDePunto, { dialogo: Dialogo; texto: string; icono: typeof Scale }>
> = {
  TICKET: { dialogo: "ticket", texto: "Registrar ticket de báscula", icono: Scale },
  ID_DUPLICADO: {
    dialogo: "id-duplicado",
    texto: "Resolver ID duplicado",
    icono: Fingerprint,
  },
  REMISION: { dialogo: "remision", texto: "Marcar remisión recibida", icono: FileCheck2 },
};

/**
 * Vista «Por cerrar» del cierre de ciclo (paso 5 del sub-plan 19b): los
 * ciclos a 7 días o menos de su fin, el checklist del elegido con las
 * acciones que resuelven lo rojo, las tarjetas «por qué y qué hacer» y el
 * cierre. Sin `ganaderia.cierre.cerrar` es de solo lectura.
 */
export function VistaPorCerrar({
  datos,
  listo,
  hoy,
}: {
  datos: DatosDeCierre;
  listo: boolean;
  hoy: FechaISO;
}) {
  const [elegidoId, setElegidoId] = useState<string>();
  const [dialogo, setDialogo] = useState<Dialogo>();
  const filas = listo ? filasPorCerrar(datos, hoy) : [];
  // Un elegido que ya no está (se cerró o es de otra sucursal) cede al primero.
  const seleccion = filas.find((f) => f.ciclo.id === elegidoId) ?? filas[0];

  const remision = useMutacion({
    ejecutar: (cicloId: string) => marcarRemision(cicloId),
    exito: (ciclo) => `Se marcó recibida la remisión del ciclo ${ciclo.folio}.`,
  });

  if (listo && filas.length === 0) {
    return (
      <SectionCard>
        <EmptyState
          icono={CalendarCheck}
          titulo="Sin ciclos por cerrar"
          descripcion={`Aquí aparece cada ciclo abierto a ${formatCantidad(DIAS_PARA_CIERRE, "día", "días")} o menos de su último día, o ya pasado de él.`}
        />
      </SectionCard>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionCard sinPadding>
        <DataTable
          columnas={COLUMNAS}
          datos={filas}
          cargando={!listo}
          idDeFila={(f) => f.ciclo.id}
          filaActivaId={seleccion?.ciclo.id}
          onFilaClick={(f) => setElegidoId(f.ciclo.id)}
          ocultarEnMovil={["ambar"]}
        />
      </SectionCard>
      {seleccion ? (
        <Detalle
          key={seleccion.ciclo.id}
          fila={seleccion}
          datos={datos}
          hoy={hoy}
          onAccion={setDialogo}
        />
      ) : null}
      {seleccion && dialogo === "ticket" ? (
        <DialogoPesaje
          ciclo={seleccion.ciclo}
          tipoFijo="SALIDA"
          hoy={hoy}
          onCerrar={() => setDialogo(undefined)}
        />
      ) : null}
      {seleccion && dialogo === "id-duplicado" ? (
        <DialogoIdDuplicado
          ciclo={seleccion.ciclo}
          corral={seleccion.corral}
          onCerrar={() => setDialogo(undefined)}
        />
      ) : null}
      {seleccion ? (
        <DialogoConfirmar
          abierto={dialogo === "remision"}
          onAbiertoChange={(abierto) => setDialogo(abierto ? "remision" : undefined)}
          titulo="Marcar remisión recibida"
          descripcion={`La remisión del ciclo ${seleccion.ciclo.folio} (corral ${seleccion.corral}) quedará como recibida.`}
          textoConfirmar="Marcar recibida"
          onConfirmar={async () => {
            const resultado = await remision.ejecutar(seleccion.ciclo.id);
            if (resultado.ok) setDialogo(undefined);
          }}
        />
      ) : null}
      {seleccion && dialogo === "cierre" ? (
        <DialogoCierre
          ciclo={seleccion.ciclo}
          corral={seleccion.corral}
          pesajes={datos.pesajes}
          consumos={datos.consumos}
          listas={datos.listas}
          hoy={hoy}
          onCerrar={() => setDialogo(undefined)}
        />
      ) : null}
    </div>
  );
}

function Detalle({
  fila,
  datos,
  hoy,
  onAccion,
}: {
  fila: FilaPorCerrar;
  datos: DatosDeCierre;
  hoy: FechaISO;
  onAccion: (dialogo: Dialogo) => void;
}) {
  const { ciclo, checklist } = fila;
  const permiso = puedeCerrarse(checklist);
  const margen = entradaDeMargen(ciclo, datos.pesajes, datos.consumos, datos.listas, hoy);
  const tarjetas = tarjetasDeCierre({ ciclo, margen });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <SectionCard
        titulo={`Checklist de pre-cierre · ${fila.corral}`}
        extra={
          <SoloConPermiso
            permiso={PERMISO_CERRAR}
            alterno={<StatusChip tono="neutro" etiqueta="Solo lectura" />}
          >
            <Button
              disabled={!permiso.puede}
              aria-describedby={permiso.puede ? undefined : ID_MOTIVO_CERRAR}
              onClick={() => onAccion("cierre")}
            >
              <CircleCheckBig aria-hidden />
              Cerrar ciclo
            </Button>
          </SoloConPermiso>
        }
      >
        <div className="flex flex-col gap-3">
          {permiso.puede ? null : (
            <SoloConPermiso permiso={PERMISO_CERRAR}>
              <MotivoDeshabilitado id={ID_MOTIVO_CERRAR} motivo={permiso.motivo} />
            </SoloConPermiso>
          )}
          <ul className="flex flex-col divide-y divide-borde rounded-md border border-borde">
            {checklist.map((punto) => {
              const accion =
                punto.estado === "ROJO" ? ACCION_DE_PUNTO[punto.id] : undefined;
              const Icono = accion?.icono;
              return (
                <li
                  key={punto.id}
                  className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col">
                    <span className="text-sm text-texto">{punto.etiqueta}</span>
                    <span className="text-xs text-texto-secundario">
                      {ETIQUETA_ESTADO_DE_PUNTO[punto.estado]}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusChip
                      tono={TONO_ESTADO_DE_PUNTO[punto.estado]}
                      etiqueta={punto.texto}
                    />
                    {accion && Icono ? (
                      <SoloConPermiso permiso={PERMISO_CERRAR}>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onAccion(accion.dialogo)}
                        >
                          <Icono aria-hidden />
                          {accion.texto}
                        </Button>
                      </SoloConPermiso>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </SectionCard>
      <SectionCard titulo="Por qué y qué hacer">
        {tarjetas.length > 0 ? (
          <div className="flex flex-col gap-3">
            {tarjetas.map((tarjeta) => (
              <TarjetaPorQue key={tarjeta.id} tarjeta={tarjeta} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-texto-secundario">
            {margen
              ? "Sin observaciones: el margen proyectado alcanza el objetivo de su clase."
              : "Sin precio vigente de venta o de maíz: no se puede medir el margen."}
          </p>
        )}
      </SectionCard>
    </div>
  );
}
