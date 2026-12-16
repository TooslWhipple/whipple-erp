"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { PiggyBank } from "lucide-react";

import {
  BarraProgreso,
  CampoFormulario,
  CampoMoneda,
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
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
import { repoAutorizaciones } from "@/nucleo/autorizaciones";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { anioDe, hoy as hoyReal } from "@/nucleo/fechas";
import { formatNumero, formatPorcentaje } from "@/nucleo/formato";

import { repoCentros, repoOrdenes, repoPresupuestos } from "../datos/repositorios";
import { fijarPresupuesto } from "../datos/servicios";
import { ETIQUETA_NIVEL, TONO_NIVEL } from "../dominio/presupuesto";
import type { TipoCentro } from "../dominio/tipos";
import {
  aniosDelSelector,
  filasPresupuesto,
  totalesPresupuesto,
  type FilaPresupuesto,
} from "./agregados";

const ETIQUETA_TIPO_CENTRO: Readonly<Record<TipoCentro, string>> = {
  OBRA: "Obra",
  INMUEBLE: "Inmueble",
  TALLER: "Taller",
  GENERAL: "General",
};

/**
 * Presupuestos de mantenimiento por centro y año (decisión 5): monto, lo
 * usado, lo disponible y su nivel; con `mantenimiento.presupuestos.editar` se
 * fija el monto, y fijarlo en un centro sin presupuesto lo crea.
 */
export function PantallaPresupuestos() {
  const clienteConsultas = useQueryClient();
  const centros = useLista(repoCentros);
  const presupuestos = useLista(repoPresupuestos);
  const ordenes = useLista(repoOrdenes);
  const autorizaciones = useLista(repoAutorizaciones);
  const hoy = hoyReal();
  const [anio, setAnio] = useState(anioDe(hoy));
  const [fijando, setFijando] = useState<FilaPresupuesto | undefined>(undefined);

  const listas = [centros, presupuestos, ordenes, autorizaciones];
  const error = listas.find((l) => l.error)?.error ?? null;
  const cargando = listas.some((l) => l.cargando);
  const filas = useMemo(
    () =>
      filasPresupuesto(
        centros.datos,
        presupuestos.datos,
        ordenes.datos,
        autorizaciones.datos,
        anio,
      ),
    [centros.datos, presupuestos.datos, ordenes.datos, autorizaciones.datos, anio],
  );
  const totales = totalesPresupuesto(filas);
  const anios = aniosDelSelector(presupuestos.datos, hoy);

  const columnas: ColumnDef<FilaPresupuesto>[] = [
    {
      id: "centro",
      header: "Centro",
      accessorFn: (f) => f.centro.nombre,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-texto">
            {row.original.centro.nombre}
          </span>
          <span className="text-xs text-texto-secundario">
            {ETIQUETA_TIPO_CENTRO[row.original.centro.tipo]}
          </span>
        </span>
      ),
    },
    {
      id: "monto",
      header: "Presupuesto",
      accessorFn: (f) => f.presupuesto?.monto,
      cell: ({ row }) =>
        row.original.presupuesto ? (
          <MoneyAmount valor={row.original.presupuesto.monto} />
        ) : (
          <span className="text-texto-terciario">Sin presupuesto</span>
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "usado",
      header: "Usado",
      accessorFn: (f) => f.usado,
      cell: ({ getValue }) => <MoneyAmount valor={getValue<number>()} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "disponible",
      header: "Disponible",
      accessorFn: (f) => f.disponible,
      cell: ({ row }) =>
        row.original.disponible === undefined ? (
          <span className="text-texto-terciario">—</span>
        ) : (
          <MoneyAmount
            valor={row.original.disponible}
            className={row.original.disponible < 0 ? "text-peligro" : undefined}
          />
        ),
      meta: { alinear: "derecha" },
    },
    {
      id: "nivel",
      header: "Nivel",
      accessorFn: (f) => (f.nivel ? ETIQUETA_NIVEL[f.nivel] : "Sin presupuesto"),
      cell: ({ row }) => {
        const { nivel, fraccion, centro } = row.original;
        if (!nivel || fraccion === undefined) {
          return <span className="text-xs text-texto-terciario">Sin presupuesto</span>;
        }
        return (
          <span className="flex items-center gap-2">
            <BarraProgreso
              valor={fraccion}
              tono={TONO_NIVEL[nivel]}
              etiqueta={`Uso del presupuesto de ${centro.nombre}`}
            />
            <StatusChip tono={TONO_NIVEL[nivel]} etiqueta={ETIQUETA_NIVEL[nivel]} />
          </span>
        );
      },
      meta: {
        valorCsv: (f) =>
          f.fraccion === undefined ? "" : formatPorcentaje(f.fraccion, 0),
      },
    },
    {
      id: "acciones",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <SoloConPermiso permiso="mantenimiento.presupuestos.editar">
          <Button size="sm" variant="outline" onClick={() => setFijando(row.original)}>
            Fijar monto
          </Button>
        </SoloConPermiso>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Presupuestos"
        conteo={filas.length}
        descripcion="Presupuesto anual de mantenimiento por centro: cuenta el costo real de lo terminado y el estimado de lo demás; no cuentan las canceladas ni los sobregiros sin autorizar."
        acciones={
          <Select
            items={Object.fromEntries(anios.map((a) => [String(a), String(a)]))}
            value={String(anio)}
            onValueChange={(valor) => setAnio(Number(valor))}
          >
            <SelectTrigger size="sm" aria-label="Año del presupuesto" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {anios.map((a) => (
                <SelectItem key={a} value={String(a)}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <KpiRow>
        <KpiCard
          etiqueta="Presupuestado"
          valor={<MoneyAmount valor={totales.monto} />}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="Usado"
          valor={<MoneyAmount valor={totales.usado} />}
          subtexto={
            totales.monto > 0
              ? `${formatPorcentaje(totales.usado / totales.monto, 0)} de lo presupuestado`
              : undefined
          }
          cargando={cargando}
        />
        <KpiCard
          etiqueta="En alerta"
          valor={formatNumero(totales.enAlerta)}
          subtexto="centros al 80% o más"
          tono={totales.enAlerta > 0 ? "alerta" : "neutro"}
          cargando={cargando}
        />
        <KpiCard
          etiqueta="En sobregiro"
          valor={formatNumero(totales.enSobregiro)}
          subtexto="centros que pasaron su presupuesto"
          tono={totales.enSobregiro > 0 ? "peligro" : "neutro"}
          cargando={cargando}
        />
      </KpiRow>
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <SectionCard titulo={`Centros de mantenimiento · ${anio}`} sinPadding>
          <DataTable
            columnas={columnas}
            datos={filas}
            cargando={cargando}
            idDeFila={(f) => f.centro.id}
            busqueda={{ marcador: "Buscar centro" }}
            exportar={{ nombreArchivo: `presupuestos-mantenimiento-${anio}` }}
            ocultarEnMovil={["disponible"]}
            vacio={
              <EmptyState
                icono={PiggyBank}
                titulo="Todavía no hay centros de mantenimiento"
                descripcion="Cada obra, taller y la operación general tienen su centro con su presupuesto anual."
              />
            }
          />
        </SectionCard>
      )}
      {fijando ? (
        <DialogoFijarMonto
          key={fijando.centro.id}
          fila={fijando}
          anio={anio}
          onCerrar={() => setFijando(undefined)}
        />
      ) : null}
    </>
  );
}

function DialogoFijarMonto({
  fila,
  anio,
  onCerrar,
}: {
  fila: FilaPresupuesto;
  anio: number;
  onCerrar: () => void;
}) {
  // Vacío se guarda como NaN, igual que en los formularios: el servicio lo rechaza.
  const [monto, setMonto] = useState(fila.presupuesto?.monto ?? Number.NaN);
  const fijar = useMutacion({
    ejecutar: (nuevo: number) => fijarPresupuesto(fila.centro.id, anio, nuevo),
    exito: "Se guardó el presupuesto.",
  });
  return (
    <Dialog
      open
      onOpenChange={(abrir) => {
        if (!abrir) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Presupuesto {anio}</DialogTitle>
          <DialogDescription>
            {fila.presupuesto
              ? `Cambia el monto de ${fila.centro.nombre}.`
              : `${fila.centro.nombre} no tiene presupuesto en ${anio}: al guardarlo se crea.`}
          </DialogDescription>
        </DialogHeader>
        <CampoFormulario etiqueta="Monto anual" htmlFor="presupuesto-monto" requerido>
          <CampoMoneda
            id="presupuesto-monto"
            valor={Number.isFinite(monto) ? monto : undefined}
            onChange={(valor) => setMonto(valor ?? Number.NaN)}
          />
        </CampoFormulario>
        <DialogFooter>
          <Button variant="outline" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button
            disabled={!Number.isFinite(monto) || fijar.pendiente}
            onClick={async () => {
              const resultado = await fijar.ejecutar(monto);
              if (resultado.ok) onCerrar();
            }}
          >
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
