"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FolderX, HardHat, Pencil } from "lucide-react";

import {
  BarraProgreso,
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
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ETIQUETA_CLASIFICACION, repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useElemento, useLista } from "@/nucleo/datos/hooks";
import { formatFecha, formatMonedaCompacta, formatPorcentaje } from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { repoProyectos } from "../datos/repositorios";
import {
  ETIQUETA_ESTADO_PROYECTO,
  TONO_ESTADO_PROYECTO,
  margenEsperado,
  presupuestoTotal,
  rentabilidadEsperada,
  repartoPresupuesto,
} from "../dominio/reglas";
import type { Proyecto } from "../dominio/tipos";
import { DialogoProyecto } from "../lista/dialogo-proyecto";
import { Renglon } from "../lista/renglon";

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 py-1.5 text-sm">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}

function VolverALista() {
  return (
    <Link href="/proyectos" className={buttonVariants({ variant: "outline" })}>
      <ArrowLeft aria-hidden />
      Volver a proyectos
    </Link>
  );
}

function CargandoDetalle() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-80" />
        <Skeleton className="h-4 w-56" />
      </div>
      <Skeleton className="h-24 w-full rounded-lg" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-64 w-full rounded-lg" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    </div>
  );
}

/** Detalle de un proyecto: datos generales, presupuesto por clasificación y rentabilidad. */
export function DetalleProyecto({ proyectoId }: { proyectoId: string }) {
  const consultaProyecto = useElemento(repoProyectos, proyectoId);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const sucursales = useLista(repoSucursales);
  const proyecto = consultaProyecto.dato;
  // Cliente, responsable y sucursal se resuelven contra sus listas: sin ellas el
  // detalle mostraría "no encontrado" o ids crudos mientras cargan o si fallan.
  const error =
    consultaProyecto.error ?? clientes.error ?? usuarios.error ?? sucursales.error;
  const cargando =
    consultaProyecto.cargando ||
    clientes.cargando ||
    usuarios.cargando ||
    sucursales.cargando;
  const clienteConsultas = useQueryClient();
  const obraActiva = useModuloActivo("obra");
  const puedeVerObra = usePermiso("obra.control.ver");
  const [editando, setEditando] = useState(false);

  if (error) {
    return (
      <EstadoError
        error={error}
        onReintentar={() =>
          void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
        }
      />
    );
  }
  if (cargando) {
    return <CargandoDetalle />;
  }
  if (!proyecto) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={FolderX}
          titulo="No encontramos este proyecto"
          descripcion="Puede que no exista o que sea de otra sucursal. Revisa la sucursal elegida en la barra superior."
          accion={<VolverALista />}
        />
      </div>
    );
  }

  const cliente = clientes.datos.find((c) => c.id === proyecto.clienteId);
  const responsable = usuarios.datos.find((u) => u.id === proyecto.responsableId);
  const sucursal = sucursales.datos.find((s) => s.id === proyecto.sucursalId);

  return (
    <>
      <PageHeader
        titulo={proyecto.nombre}
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono">{proyecto.clave}</span>
            <span aria-hidden>·</span>
            <span>{cliente?.nombre ?? "Cliente no encontrado"}</span>
            <StatusChip
              tono={TONO_ESTADO_PROYECTO[proyecto.estado]}
              etiqueta={ETIQUETA_ESTADO_PROYECTO[proyecto.estado]}
            />
          </span>
        }
        acciones={
          <>
            <VolverALista />
            {obraActiva && puedeVerObra ? (
              <Link
                href={`/obra/${proyecto.id}`}
                className={buttonVariants({ variant: "outline" })}
              >
                <HardHat aria-hidden />
                Control de obra
              </Link>
            ) : null}
            <SoloConPermiso permiso="proyectos.proyectos.editar">
              <Button onClick={() => setEditando(true)}>
                <Pencil aria-hidden />
                Editar proyecto
              </Button>
            </SoloConPermiso>
          </>
        }
      />

      <IndicadoresProyecto proyecto={proyecto} />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <SectionCard titulo="Datos generales">
          <dl>
            <Dato etiqueta="Cliente">
              {cliente ? (
                <span>
                  {cliente.nombre}{" "}
                  <span className="font-mono text-xs text-texto-secundario">
                    {cliente.rfc}
                  </span>
                </span>
              ) : (
                "Cliente no encontrado"
              )}
            </Dato>
            <Dato etiqueta="Responsable">{responsable?.nombre ?? "Sin responsable"}</Dato>
            <Dato etiqueta="Sucursal">{sucursal?.nombre ?? proyecto.sucursalId}</Dato>
            <Dato etiqueta="Inicio">{formatFecha(proyecto.fechaInicio)}</Dato>
            <Dato etiqueta="Fin estimado">
              {proyecto.fechaFinEstimada ? (
                formatFecha(proyecto.fechaFinEstimada)
              ) : (
                <span className="text-texto-terciario">Sin fecha</span>
              )}
            </Dato>
            <Dato etiqueta="Ubicación">
              {proyecto.ubicacion ?? (
                <span className="text-texto-terciario">Sin capturar</span>
              )}
            </Dato>
            {proyecto.descripcion ? (
              <Dato etiqueta="Descripción">
                <span className="whitespace-pre-line">{proyecto.descripcion}</span>
              </Dato>
            ) : null}
          </dl>
        </SectionCard>

        <div className="flex flex-col gap-6">
          <SectionCard titulo="Presupuesto por clasificación">
            <ul className="flex flex-col gap-4">
              {repartoPresupuesto(proyecto).map(({ clasificacion, monto, fraccion }) => (
                <li key={clasificacion} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span>{ETIQUETA_CLASIFICACION[clasificacion]}</span>
                    <MoneyAmount valor={monto} />
                  </div>
                  <BarraProgreso
                    valor={fraccion}
                    etiqueta={`${ETIQUETA_CLASIFICACION[clasificacion]}: parte del presupuesto`}
                  />
                </li>
              ))}
              <li>
                <Renglon etiqueta="Presupuesto total" fuerte>
                  <MoneyAmount valor={presupuestoTotal(proyecto)} />
                </Renglon>
              </li>
            </ul>
          </SectionCard>

          <SectionCard titulo="Rentabilidad esperada">
            <div className="flex flex-col gap-2">
              <Renglon etiqueta="Venta sin IVA">
                <MoneyAmount valor={proyecto.subtotalVenta} />
              </Renglon>
              <Renglon etiqueta="Presupuesto total">
                <MoneyAmount valor={-presupuestoTotal(proyecto)} />
              </Renglon>
              <Renglon etiqueta="Rentabilidad esperada" fuerte>
                <MoneyAmount valor={rentabilidadEsperada(proyecto)} conSigno />
              </Renglon>
              <p className="text-xs text-texto-terciario">
                El IVA ({formatMonedaCompacta(proyecto.ivaVenta)}) no cuenta: no es
                ingreso de la empresa.
              </p>
            </div>
          </SectionCard>
        </div>
      </div>

      <DialogoProyecto
        abierto={editando}
        onAbiertoChange={setEditando}
        proyecto={proyecto}
      />
    </>
  );
}

function IndicadoresProyecto({ proyecto }: { proyecto: Proyecto }) {
  const rentabilidad = rentabilidadEsperada(proyecto);
  const margen = margenEsperado(proyecto);
  return (
    <KpiRow>
      <KpiCard
        etiqueta="Valor de venta"
        valor={formatMonedaCompacta(proyecto.valorVenta)}
        subtexto={`${formatMonedaCompacta(proyecto.subtotalVenta)} más IVA`}
      />
      <KpiCard
        etiqueta="Presupuesto"
        valor={formatMonedaCompacta(presupuestoTotal(proyecto))}
        subtexto="de costo, sin IVA"
      />
      <KpiCard
        etiqueta="Rentabilidad esperada"
        valor={formatMonedaCompacta(rentabilidad)}
        tono={rentabilidad < 0 ? "peligro" : "positivo"}
        subtexto="venta sin IVA menos presupuesto"
      />
      <KpiCard
        etiqueta="Margen esperado"
        valor={formatPorcentaje(margen)}
        tono={margen < 0 ? "peligro" : "neutro"}
        subtexto="sobre la venta sin IVA"
      />
    </KpiRow>
  );
}
