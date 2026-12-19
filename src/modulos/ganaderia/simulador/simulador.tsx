"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Calculator, ReceiptText } from "lucide-react";

import {
  CampoFormulario,
  CampoMoneda,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  ListaDesplegable,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { Input } from "@/components/ui/input";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatKilos,
  formatMoneda,
  formatPorcentaje,
} from "@/nucleo/formato";
import type { FechaISO } from "@/nucleo/tipos";

import {
  repoCiclos,
  repoListasDePrecio,
  repoProveedoresDeGanado,
} from "../datos/repositorios";
import {
  CLASE_POR_ZONA,
  ETIQUETA_ZONA,
  PARAMETROS_POR_CLASE,
} from "../dominio/parametros";
import { tonoDeMargen } from "../dominio/proyeccion";
import {
  etiquetaDeReferencia,
  MESES_DE_REFERENCIA,
  mermaEsperada,
  precioDeReferencia,
  simularCompra,
  type MermaEsperada,
  type ResultadoDeSimulacion,
} from "../dominio/simulador";
import type { CicloDeEngorda, ProveedorDeGanado } from "../dominio/tipos";
import { esquemaSimulador, SIMULADOR_VACIO, type SimuladorFormulario } from "./esquemas";

type Campo = keyof SimuladorFormulario;

const CAMPOS: readonly Campo[] = [
  "proveedorId",
  "cabezas",
  "pesoOrigen",
  "precioOfrecido",
  "horasEnRuta",
  "raza",
];

/** Un número capturado: `NaN` si el campo está vacío. */
function numeroDe(texto: string): number {
  return texto.trim() === "" ? Number.NaN : Number(texto);
}

function textoDeMerma(
  esperada: MermaEsperada | undefined,
  proveedor: ProveedorDeGanado,
): string {
  if (!esperada) return "Merma supuesta (sin historial)";
  const embarques = formatCantidad(
    esperada.embarques,
    "embarque reciente",
    "embarques recientes",
  );
  return esperada.origen === "proveedor"
    ? `Promedio del proveedor: ${embarques}`
    : `Promedio de la zona ${ETIQUETA_ZONA[proveedor.zona]}: ${embarques}; el proveedor tiene poco historial`;
}

/**
 * Simulador de compra (paso 2 del sub-plan 19b, captura p24-3): con el
 * proveedor, las cabezas, el peso y el precio ofrecido calcula, sin guardar
 * nada, la merma esperada, el costo por kilo llegado, el margen con merma y
 * el punto de equilibrio. Los ciclos se leen de todas las sucursales: el
 * historial es del proveedor, no de la sucursal activa.
 */
export function PantallaSimulador() {
  const clienteConsultas = useQueryClient();
  const hoy = hoyReal();
  const proveedores = useLista(repoProveedoresDeGanado);
  const listas = useLista(repoListasDePrecio);
  const ciclos = useConsulta([repoCiclos.coleccion, "todas"], () =>
    repoCiclos.listarTodas(),
  );
  const [valores, setValores] = useState<SimuladorFormulario>(SIMULADOR_VACIO);
  const [tocados, setTocados] = useState<ReadonlySet<Campo>>(new Set());

  const consultas = [proveedores, listas, ciclos];
  const cargando = consultas.some((c) => c.cargando);
  const error = consultas.find((c) => c.error !== null)?.error ?? null;
  const listo = !cargando && error === null;

  const activos = listo ? proveedores.datos.filter((p) => p.activo) : [];
  const proveedor = activos.find((p) => p.id === valores.proveedorId);
  const historial = listo ? (ciclos.datos ?? []) : [];

  const validacion = esquemaSimulador.safeParse(valores);
  const errores = new Map<Campo, string>();
  if (!validacion.success) {
    for (const issue of validacion.error.issues) {
      const campo = CAMPOS.find((c) => c === issue.path[0]);
      if (campo && tocados.has(campo) && !errores.has(campo)) {
        errores.set(campo, issue.message);
      }
    }
  }
  const datos = validacion.success ? validacion.data : undefined;
  const resultado =
    datos && proveedor
      ? simularCompra({
          proveedor,
          cabezas: datos.cabezas,
          pesoOrigen: datos.pesoOrigen,
          precioOfrecido: datos.precioOfrecido,
          horasEnRuta: datos.horasEnRuta,
          ciclos: historial,
          listas: listas.datos,
          hoy,
        })
      : undefined;

  function cambiar<C extends Campo>(campo: C, valor: SimuladorFormulario[C]) {
    setValores((v) => ({ ...v, [campo]: valor }));
    setTocados((t) => new Set(t).add(campo));
  }

  const motivoProveedor = !listo
    ? "Cargando proveedores de ganado."
    : activos.length === 0
      ? "No hay proveedores de ganado activos."
      : undefined;

  return (
    <>
      <PageHeader
        titulo="Simulador de compra"
        descripcion="Antes de comprar: cuánto pagar por kilo según la merma esperada del origen, el margen con merma y el punto de equilibrio. No guarda nada."
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <SectionCard titulo="Datos de la compra">
            <div className="grid gap-4">
              <div className="flex flex-col gap-1.5">
                <ListaDesplegable<string>
                  id="simulador-proveedor"
                  etiqueta="Proveedor de ganado"
                  opciones={activos.map((p) => ({ valor: p.id, etiqueta: p.nombre }))}
                  valor={valores.proveedorId}
                  onChange={(proveedorId) => cambiar("proveedorId", proveedorId)}
                  motivo={motivoProveedor}
                />
                <p className="text-xs text-texto-terciario">
                  Los proveedores de ganado se administran en Ganadería, no en Catálogos.
                </p>
                {errores.get("proveedorId") ? (
                  <p role="alert" className="text-xs text-peligro">
                    {errores.get("proveedorId")}
                  </p>
                ) : null}
              </div>
              {proveedor ? (
                <p className="text-sm text-texto">
                  <span className="text-texto-secundario">Origen → Clase: </span>
                  <span className="font-medium">
                    Zona {ETIQUETA_ZONA[proveedor.zona]} →{" "}
                    {CLASE_POR_ZONA[proveedor.zona]}
                  </span>
                </p>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <CampoFormulario
                  etiqueta="Cabezas"
                  htmlFor="simulador-cabezas"
                  requerido
                  error={errores.get("cabezas")}
                >
                  <Input
                    id="simulador-cabezas"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    className="tabular-nums"
                    aria-invalid={errores.has("cabezas") ? true : undefined}
                    onChange={(e) => cambiar("cabezas", numeroDe(e.target.value))}
                  />
                </CampoFormulario>
                <CampoFormulario
                  etiqueta="Peso de origen (kg por cabeza)"
                  htmlFor="simulador-peso"
                  requerido
                  error={errores.get("pesoOrigen")}
                >
                  <Input
                    id="simulador-peso"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={0.1}
                    className="tabular-nums"
                    aria-invalid={errores.has("pesoOrigen") ? true : undefined}
                    onChange={(e) => cambiar("pesoOrigen", numeroDe(e.target.value))}
                  />
                </CampoFormulario>
                <CampoFormulario
                  etiqueta="Precio ofrecido por kg"
                  htmlFor="simulador-precio"
                  requerido
                  error={errores.get("precioOfrecido")}
                >
                  <CampoMoneda
                    id="simulador-precio"
                    valor={
                      Number.isNaN(valores.precioOfrecido)
                        ? undefined
                        : valores.precioOfrecido
                    }
                    onChange={(precio) => cambiar("precioOfrecido", precio ?? Number.NaN)}
                    aria-invalid={errores.has("precioOfrecido") ? true : undefined}
                  />
                </CampoFormulario>
                <CampoFormulario
                  etiqueta="Horas en ruta"
                  htmlFor="simulador-horas"
                  requerido
                  error={errores.get("horasEnRuta")}
                >
                  <Input
                    id="simulador-horas"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={0.5}
                    className="tabular-nums"
                    aria-invalid={errores.has("horasEnRuta") ? true : undefined}
                    onChange={(e) => cambiar("horasEnRuta", numeroDe(e.target.value))}
                  />
                </CampoFormulario>
              </div>
              <CampoFormulario
                etiqueta="Raza (opcional)"
                htmlFor="simulador-raza"
                error={errores.get("raza")}
                ayuda="Solo de registro: no cambia el cálculo."
              >
                <Input
                  id="simulador-raza"
                  autoComplete="off"
                  aria-invalid={errores.has("raza") ? true : undefined}
                  onChange={(e) => cambiar("raza", e.target.value)}
                />
              </CampoFormulario>
            </div>
          </SectionCard>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="grid gap-4 md:grid-cols-2">
              <SectionCard
                titulo={`Precio de referencia del proveedor (histórico ${formatCantidad(MESES_DE_REFERENCIA, "mes", "meses")})`}
              >
                <Referencia proveedor={proveedor} ciclos={historial} hoy={hoy} />
              </SectionCard>
              <SectionCard titulo="Merma esperada por origen">
                <Merma proveedor={proveedor} ciclos={historial} resultado={resultado} />
              </SectionCard>
            </div>
            <Indicadores
              listo={listo}
              completo={datos !== undefined && proveedor !== undefined}
              resultado={resultado}
              precioOfrecido={datos?.precioOfrecido}
            />
          </div>
        </div>
      )}
    </>
  );
}

function Referencia({
  proveedor,
  ciclos,
  hoy,
}: {
  proveedor: ProveedorDeGanado | undefined;
  ciclos: readonly CicloDeEngorda[];
  hoy: FechaISO;
}) {
  if (!proveedor) {
    return <p className="text-sm text-texto-secundario">Elige un proveedor.</p>;
  }
  const referencia = precioDeReferencia(ciclos, proveedor.id, hoy);
  return (
    <div className="flex flex-col gap-2">
      {referencia ? (
        <p className="text-xs text-texto-secundario">
          {etiquetaDeReferencia(referencia.embarques)}
        </p>
      ) : null}
      {referencia ? (
        <dl className="grid grid-cols-3 gap-2">
          <Dato etiqueta="Mínimo">{formatMoneda(referencia.minimo)}</Dato>
          <Dato etiqueta="Promedio">{formatMoneda(referencia.promedio)}</Dato>
          <Dato etiqueta="Máximo">{formatMoneda(referencia.maximo)}</Dato>
        </dl>
      ) : (
        <p className="text-sm font-medium text-texto">Sin historial</p>
      )}
      {referencia ? (
        <p className="text-xs text-texto-terciario">
          Con {formatCantidad(referencia.embarques, "embarque", "embarques")} desde hace{" "}
          {formatCantidad(MESES_DE_REFERENCIA, "mes", "meses")}
        </p>
      ) : null}
    </div>
  );
}

function Merma({
  proveedor,
  ciclos,
  resultado,
}: {
  proveedor: ProveedorDeGanado | undefined;
  ciclos: readonly CicloDeEngorda[];
  resultado: ResultadoDeSimulacion | undefined;
}) {
  if (!proveedor) {
    return <p className="text-sm text-texto-secundario">Elige un proveedor.</p>;
  }
  const esperada = mermaEsperada(ciclos, proveedor);
  const merma = resultado?.merma ?? esperada?.merma;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-2xl leading-8 font-semibold text-texto tabular-nums">
          {merma === undefined ? "—" : formatPorcentaje(merma)}
        </span>
        {resultado ? (
          <StatusChip
            tono={resultado.dentroDeTolerancia ? "verde" : "ambar"}
            etiqueta={`${resultado.dentroDeTolerancia ? "dentro de" : "fuera de"} ${formatPorcentaje(resultado.tolerancia)}`}
          />
        ) : null}
      </div>
      <p className="text-xs text-texto-secundario">{textoDeMerma(esperada, proveedor)}</p>
      {resultado ? null : (
        <p className="text-xs text-texto-terciario">
          Se compara con la tolerancia de las horas en ruta al completar los datos.
        </p>
      )}
      <p className="text-xs text-texto-terciario">
        Impacta peso pagado, costo por kg llegado y margen
      </p>
    </div>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs text-texto-secundario">{etiqueta}</dt>
      <dd className="text-sm font-semibold text-texto tabular-nums">{children}</dd>
    </div>
  );
}

function Indicadores({
  listo,
  completo,
  resultado,
  precioOfrecido,
}: {
  listo: boolean;
  completo: boolean;
  resultado: ResultadoDeSimulacion | undefined;
  precioOfrecido: number | undefined;
}) {
  if (!listo) {
    return (
      <KpiRow>
        <KpiCard etiqueta="Peso llegado" valor="" cargando />
        <KpiCard etiqueta="Costo por kg llegado" valor="" cargando />
        <KpiCard etiqueta="Margen esperado con merma" valor="" cargando />
        <KpiCard etiqueta="Punto de equilibrio" valor="" cargando />
      </KpiRow>
    );
  }
  if (!completo) {
    return (
      <SectionCard>
        <EmptyState
          icono={Calculator}
          titulo="Completa los datos de la compra"
          descripcion="Con proveedor, cabezas, peso de origen, precio ofrecido y horas en ruta verás el costo por kilo llegado, el margen y el punto de equilibrio."
        />
      </SectionCard>
    );
  }
  if (!resultado || precioOfrecido === undefined) {
    return (
      <SectionCard>
        <EmptyState
          icono={ReceiptText}
          titulo="Faltan listas de precio para simular"
          descripcion="Hace falta el precio de venta vigente de la clase y el del maíz de la semana."
        />
      </SectionCard>
    );
  }
  const objetivo = PARAMETROS_POR_CLASE[resultado.clase].margenObjetivo;
  return (
    <KpiRow>
      <KpiCard
        etiqueta="Peso llegado"
        valor={formatKilos(resultado.pesoLlegado)}
        subtexto="Por cabeza"
      />
      <KpiCard
        etiqueta="Costo por kg llegado"
        valor={formatMoneda(resultado.costoPorKiloLlegado)}
        subtexto={`Contra ${formatMoneda(precioOfrecido)} en origen`}
      />
      <KpiCard
        etiqueta="Margen esperado con merma"
        valor={formatPorcentaje(resultado.margen)}
        subtexto={
          <span className="inline-flex flex-wrap items-center gap-1">
            <StatusChip
              tono={tonoDeMargen(resultado.margen, resultado.clase)}
              etiqueta={`Objetivo ${formatPorcentaje(objetivo)}`}
            />
            Utilidad {formatMoneda(resultado.utilidad)}
          </span>
        }
      />
      <KpiCard
        etiqueta="Punto de equilibrio"
        valor={`${formatMoneda(resultado.puntoDeEquilibrio)}/kg`}
        tono={resultado.pasaDelEquilibrio ? "peligro" : "neutro"}
        subtexto={
          resultado.pasaDelEquilibrio
            ? "El precio ofrecido lo pasa: se perdería dinero"
            : "Precio máximo por kg de origen"
        }
      />
    </KpiRow>
  );
}
