"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FolderX } from "lucide-react";

import { EmptyState, EstadoError, SegmentedControl } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { repoClientes, repoProveedores } from "@/modulos/catalogos";
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useElemento, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  repoContratosObra,
  repoCortes,
  repoCronograma,
  repoEstimaciones,
  repoLicitaciones,
} from "../datos/repositorios";
import type { ContextoExpediente } from "./contexto";
import { EncabezadoExpediente } from "./encabezado-expediente";
import { PESTANAS } from "./pestanas";

function CargandoExpediente() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-80" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-24 w-full rounded-lg" />
      <Skeleton className="h-8 w-96 rounded-md" />
      <Skeleton className="h-72 w-full rounded-lg" />
    </div>
  );
}

/** Expediente de obra de un proyecto: encabezado con indicadores y pestañas. */
export function Expediente({ proyectoId }: { proyectoId: string }) {
  const clienteConsultas = useQueryClient();
  const proyecto = useElemento(repoProyectos, proyectoId);
  const clientes = useLista(repoClientes);
  const proveedores = useLista(repoProveedores);
  const usuarios = useLista(repoUsuarios);
  const contratos = useLista(repoContratosObra);
  const cronograma = useLista(repoCronograma);
  const cortes = useLista(repoCortes);
  const estimaciones = useLista(repoEstimaciones);
  const licitaciones = useLista(repoLicitaciones);
  const puedeVerFinanzas = usePermiso("finanzas.cuentas-por-cobrar.ver");

  const [pestanaId, setPestanaId] = useState(PESTANAS[0].id);
  const [contratoEnfocadoId, setContratoEnfocadoId] = useState<string | null>(null);

  const consultas = [
    proyecto,
    clientes,
    proveedores,
    usuarios,
    contratos,
    cronograma,
    cortes,
    estimaciones,
    licitaciones,
  ];
  const error = consultas.find((c) => c.error)?.error ?? null;
  const cargando = consultas.some((c) => c.cargando);

  const delProyecto = useMemo(() => {
    const propios = contratos.datos.filter((c) => c.proyectoId === proyectoId);
    const ids = new Set(propios.map((c) => c.id));
    return {
      contratos: propios,
      cronograma: cronograma.datos.filter((a) => a.proyectoId === proyectoId),
      cortes: cortes.datos.filter((c) => ids.has(c.contratoObraId)),
      estimaciones: estimaciones.datos.filter((e) => ids.has(e.contratoObraId)),
      licitaciones: licitaciones.datos.filter((l) => l.proyectoId === proyectoId),
    };
  }, [
    proyectoId,
    contratos.datos,
    cronograma.datos,
    cortes.datos,
    estimaciones.datos,
    licitaciones.datos,
  ]);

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
    return <CargandoExpediente />;
  }
  if (!proyecto.dato) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={FolderX}
          titulo="No encontramos este proyecto"
          descripcion="Puede que no exista o que sea de otra sucursal. Revisa la sucursal elegida en la barra superior."
          accion={
            <Link href="/obra" className={buttonVariants({ variant: "outline" })}>
              <ArrowLeft aria-hidden />
              Volver a control de obra
            </Link>
          }
        />
      </div>
    );
  }

  const contexto: ContextoExpediente = {
    proyecto: proyecto.dato,
    cliente: clientes.datos.find((c) => c.id === proyecto.dato?.clienteId),
    ...delProyecto,
    proveedores: proveedores.datos,
    usuarios: usuarios.datos,
    hoy: hoy(),
    puedeVerFinanzas,
    abrirPestana: setPestanaId,
    contratoEnfocadoId,
    abrirContrato: (contratoId) => {
      setContratoEnfocadoId(contratoId);
      setPestanaId("contratos");
    },
  };
  const visibles = PESTANAS.filter((p) => p.visible(contexto));
  const activa = visibles.find((p) => p.id === pestanaId) ?? visibles[0];

  return (
    <>
      <EncabezadoExpediente {...contexto} />
      <div className="flex flex-col gap-4">
        <div className="max-w-full overflow-x-auto">
          <SegmentedControl
            etiqueta="Secciones del expediente"
            opciones={visibles.map((p) => ({ valor: p.id, etiqueta: p.etiqueta }))}
            valor={activa.id}
            onChange={(id) => {
              setContratoEnfocadoId(null);
              setPestanaId(id);
            }}
          />
        </div>
        <activa.Componente {...contexto} />
      </div>
    </>
  );
}
