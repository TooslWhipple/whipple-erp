"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Database, Info, SearchX } from "lucide-react";
import { toast } from "sonner";

import {
  BarraFiltros,
  EmptyState,
  KpiCard,
  KpiRow,
  PageHeader,
  PillsFiltro,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MODULOS } from "@/modulos/registro";
import { EVENTO_CONFIGURACION, registrarEvento } from "@/nucleo/auditoria/bitacora";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import {
  PAQUETES,
  alEncenderSolucion,
  puedeApagarseSolucion,
  solucionesDePaquete,
} from "@/nucleo/modulos/paquetes";
import {
  SOLUCIONES,
  solucionDe,
  solucionesDisponibles,
  type IdSolucion,
  type TipoSolucion,
} from "@/nucleo/modulos/soluciones";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import {
  ETIQUETA_TIPO,
  vistaCatalogo,
  type EstadoSolucion,
  type TarjetaSolucion,
} from "./agregados";
import { useAplicarPaquete } from "./aplicar-paquete";

const TODAS = "todas";

type FiltroEstado = EstadoSolucion | typeof TODAS;

const TIPOS: readonly TipoSolucion[] = ["BASE", "NUCLEO", "PLUGIN"];

/** Las soluciones que ya construyó algún módulo del registro. */
const DISPONIBLES = solucionesDisponibles(MODULOS);

function esTipo(valor: string): valor is TipoSolucion {
  return TIPOS.some((tipo) => tipo === valor);
}

function Tarjeta({
  tarjeta,
  interactiva,
  ocupada,
  motivo,
  onAlternar,
}: {
  tarjeta: TarjetaSolucion;
  interactiva: boolean;
  ocupada: boolean;
  motivo: string | undefined;
  onAlternar: (tarjeta: TarjetaSolucion) => void;
}) {
  const contenido = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium text-texto">{tarjeta.nombre}</span>
        {tarjeta.activa ? (
          <StatusChip tono="verde" etiqueta="Prendida" />
        ) : tarjeta.disponible ? (
          <StatusChip tono="neutro" etiqueta="Apagada" />
        ) : (
          <StatusChip tono="ambar" etiqueta="En construcción" />
        )}
      </span>
      <span className="text-xs text-texto-secundario">{tarjeta.descripcion}</span>
      <span className="text-xs text-texto-terciario">
        {ETIQUETA_TIPO[tarjeta.tipo]} · {tarjeta.industria}
      </span>
      {tarjeta.origen ? (
        <span className="text-xs text-texto-terciario">Origen: {tarjeta.origen}</span>
      ) : null}
    </>
  );
  const clases = cn(
    "flex w-full flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors duration-150 ease-salida",
    tarjeta.activa
      ? "border-marca bg-marca-sutil"
      : tarjeta.disponible
        ? "border-borde bg-superficie"
        : "border-dashed border-borde bg-superficie-hundida",
  );
  return (
    <li className="flex flex-col gap-1.5">
      {tarjeta.disponible && interactiva ? (
        <button
          type="button"
          aria-pressed={tarjeta.activa}
          disabled={ocupada}
          onClick={() => onAlternar(tarjeta)}
          className={cn(
            clases,
            "cursor-pointer hover:border-borde-fuerte disabled:cursor-not-allowed",
          )}
        >
          {contenido}
        </button>
      ) : (
        <div aria-disabled={!tarjeta.disponible || undefined} className={clases}>
          {contenido}
        </div>
      )}
      {motivo ? (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-atencion">
          <Info aria-hidden className="mt-px size-3.5 shrink-0" />
          {motivo}
        </p>
      ) : null}
    </li>
  );
}

/**
 * Catálogo de soluciones: una columna por área con sus soluciones, filtros,
 * paquetes y «Mi paquete». Prender o apagar una solución, o aplicar un
 * paquete, queda en la bitácora.
 */
export function PantallaCatalogo() {
  const { solucionesActivas, paquete, alternarSolucion } = useConfiguracion();
  const puedeEditar = usePermiso("administracion.catalogo.editar");
  const verOrigen = usePermiso("administracion.catalogo.ver-origen");
  const [industria, setIndustria] = useState<string>(TODAS);
  const [tipo, setTipo] = useState<string>(TODAS);
  const [estado, setEstado] = useState<FiltroEstado>(TODAS);
  const [motivo, setMotivo] = useState<{ id: IdSolucion; texto: string } | null>(null);

  const vista = useMemo(
    () =>
      vistaCatalogo({
        soluciones: SOLUCIONES,
        disponibles: DISPONIBLES,
        activas: solucionesActivas,
        filtros: {
          industria: industria === TODAS ? undefined : industria,
          tipo: esTipo(tipo) ? tipo : undefined,
          estado: estado === TODAS ? undefined : estado,
        },
        verOrigen,
      }),
    [solucionesActivas, industria, tipo, estado, verOrigen],
  );
  const hayFiltros = industria !== TODAS || tipo !== TODAS || estado !== TODAS;

  const cambiarPaquete = useAplicarPaquete();

  const cambiarSolucion = useMutacion({
    ejecutar: async ({ id, descripcion }: { id: IdSolucion; descripcion: string }) => {
      alternarSolucion(id);
      await registrarEvento({ ...EVENTO_CONFIGURACION, descripcion });
      return descripcion;
    },
  });

  async function alternar(tarjeta: TarjetaSolucion) {
    setMotivo(null);
    if (tarjeta.activa) {
      const revision = puedeApagarseSolucion(tarjeta.id, solucionesActivas, MODULOS);
      if (!revision.puede) {
        setMotivo({ id: tarjeta.id, texto: revision.motivo });
        return;
      }
      const resultado = await cambiarSolucion.ejecutar({
        id: tarjeta.id,
        descripcion: `Apagó la solución ${tarjeta.nombre}.`,
      });
      if (resultado.ok) toast.success(`${tarjeta.nombre} apagada.`);
      return;
    }
    const extra = alEncenderSolucion(tarjeta.id, solucionesActivas, MODULOS).filter(
      (id) => id !== tarjeta.id && !solucionesActivas.includes(id),
    );
    const tambien =
      extra.length > 0
        ? ` También se prendió ${extra.map((id) => solucionDe(id).nombre).join(", ")}.`
        : "";
    const resultado = await cambiarSolucion.ejecutar({
      id: tarjeta.id,
      descripcion: `Prendió la solución ${tarjeta.nombre}.${tambien}`,
    });
    if (resultado.ok) toast.success(`${tarjeta.nombre} prendida.${tambien}`);
  }

  function limpiarFiltros() {
    setIndustria(TODAS);
    setTipo(TODAS);
    setEstado(TODAS);
  }

  function alternarEstado(valor: EstadoSolucion) {
    setEstado((actual) => (actual === valor ? TODAS : valor));
  }

  const { indicadores } = vista;

  return (
    <>
      <PageHeader
        titulo="Catálogo de soluciones"
        descripcion="Todo lo que el ERP ofrece, por área. Prende lo que usa esta empresa o aplica un paquete."
        acciones={
          <SoloConPermiso permiso="administracion.modulos.ver">
            <Link
              href="/administracion/modulos"
              className={buttonVariants({ variant: "outline" })}
            >
              <Database aria-hidden />
              Datos de la demo
            </Link>
          </SoloConPermiso>
        }
      />

      <KpiRow>
        <KpiCard etiqueta="Soluciones" valor={formatNumero(indicadores.soluciones)} />
        <KpiCard etiqueta="Industrias" valor={formatNumero(indicadores.industrias)} />
        <KpiCard
          etiqueta="Disponibles"
          valor={formatNumero(indicadores.disponibles)}
          tono="positivo"
          activo={estado === "DISPONIBLE"}
          onClick={() => alternarEstado("DISPONIBLE")}
        />
        <KpiCard
          etiqueta="En construcción"
          valor={formatNumero(indicadores.enConstruccion)}
          tono="alerta"
          activo={estado === "EN_CONSTRUCCION"}
          onClick={() => alternarEstado("EN_CONSTRUCCION")}
        />
      </KpiRow>

      {!puedeEditar ? (
        <p className="rounded-lg border border-borde bg-superficie-hundida px-4 py-3 text-sm text-texto-secundario">
          Solo lectura: tu rol puede ver el catálogo, pero no cambiar las soluciones.
        </p>
      ) : null}

      <SectionCard
        titulo="Paquetes"
        extra={
          paquete === "personalizado" ? (
            <Badge variant="outline">Personalizado</Badge>
          ) : null
        }
      >
        <div
          role="radiogroup"
          aria-label="Paquete"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
        >
          {PAQUETES.map((opcion) => {
            const elegido = paquete === opcion.id;
            return (
              <button
                key={opcion.id}
                type="button"
                role="radio"
                aria-checked={elegido}
                disabled={!puedeEditar || cambiarPaquete.pendiente}
                onClick={() => {
                  setMotivo(null);
                  void cambiarPaquete.ejecutar(opcion.id);
                }}
                className={cn(
                  "flex flex-col gap-1 rounded-lg border p-4 text-left transition-colors duration-150 ease-salida disabled:cursor-not-allowed",
                  elegido
                    ? "border-marca bg-marca-sutil"
                    : "cursor-pointer border-borde bg-superficie hover:border-borde-fuerte hover:bg-superficie-hundida",
                )}
              >
                <span className="text-sm font-semibold text-texto">{opcion.nombre}</span>
                <span className="text-xs text-texto-secundario">
                  {opcion.descripcion}
                </span>
                <span className="mt-1 text-xs text-texto-terciario tabular-nums">
                  {formatNumero(solucionesDePaquete(opcion.id, MODULOS).length)}{" "}
                  soluciones disponibles
                </span>
              </button>
            );
          })}
        </div>
      </SectionCard>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <SectionCard titulo="Soluciones" sinPadding>
          <div className="px-4">
            <BarraFiltros onLimpiar={hayFiltros ? limpiarFiltros : undefined}>
              <div className="flex flex-wrap items-center gap-2 py-1.5">
                <Select
                  items={{
                    [TODAS]: "Todas las industrias",
                    ...Object.fromEntries(vista.industrias.map((i) => [i, i])),
                  }}
                  value={industria}
                  onValueChange={(valor) => setIndustria(valor ?? TODAS)}
                >
                  <SelectTrigger
                    size="sm"
                    aria-label="Filtrar por industria"
                    className="w-56"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODAS}>Todas las industrias</SelectItem>
                    {vista.industrias.map((valor) => (
                      <SelectItem key={valor} value={valor}>
                        {valor}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  items={{ [TODAS]: "Todos los tipos", ...ETIQUETA_TIPO }}
                  value={tipo}
                  onValueChange={(valor) => setTipo(valor ?? TODAS)}
                >
                  <SelectTrigger size="sm" aria-label="Filtrar por tipo" className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODAS}>Todos los tipos</SelectItem>
                    {TIPOS.map((valor) => (
                      <SelectItem key={valor} value={valor}>
                        {ETIQUETA_TIPO[valor]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <PillsFiltro<FiltroEstado>
                etiqueta="Estado"
                valor={estado}
                onChange={setEstado}
                opciones={[
                  { valor: TODAS, etiqueta: "Todas" },
                  { valor: "DISPONIBLE", etiqueta: "Disponibles" },
                  { valor: "EN_CONSTRUCCION", etiqueta: "En construcción" },
                ]}
              />
            </BarraFiltros>
          </div>
          {vista.columnas.length === 0 ? (
            <EmptyState
              icono={SearchX}
              titulo="Ninguna solución con estos filtros"
              descripcion="Cambia o limpia los filtros para ver el catálogo."
            />
          ) : (
            <div className="flex gap-4 overflow-x-auto p-4">
              {vista.columnas.map((columna) => (
                <section
                  key={columna.area}
                  aria-label={columna.area}
                  className="flex w-64 shrink-0 flex-col gap-2"
                >
                  <h3 className="flex items-baseline justify-between gap-2 text-sm font-semibold text-texto">
                    {columna.area}
                    <span className="text-xs font-normal text-texto-secundario tabular-nums">
                      {formatNumero(columna.tarjetas.length)}
                    </span>
                  </h3>
                  <ul className="flex flex-col gap-2">
                    {columna.tarjetas.map((tarjeta) => (
                      <Tarjeta
                        key={tarjeta.id}
                        tarjeta={tarjeta}
                        interactiva={puedeEditar}
                        ocupada={cambiarSolucion.pendiente}
                        motivo={motivo?.id === tarjeta.id ? motivo.texto : undefined}
                        onAlternar={(elegida) => void alternar(elegida)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          titulo="Mi paquete"
          extra={
            <span className="text-sm text-texto-secundario tabular-nums">
              {formatNumero(vista.miPaquete.length)}
            </span>
          }
          sinPadding
        >
          <ul className="divide-y divide-borde">
            {vista.miPaquete.map((tarjeta) => (
              <li key={tarjeta.id} className="flex flex-col px-4 py-2">
                <span className="text-sm text-texto">{tarjeta.nombre}</span>
                <span className="text-xs text-texto-terciario">{tarjeta.area}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </>
  );
}
