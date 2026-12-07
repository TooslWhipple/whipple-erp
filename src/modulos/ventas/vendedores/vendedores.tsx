"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Target } from "lucide-react";

import {
  EstadoError,
  PageHeader,
  SegmentedControl,
  SelectorBuscable,
  SoloConPermiso,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { useAlcanceVentas } from "../comun/piezas";
import {
  repoFacturasVenta,
  repoMetas,
  repoPedidos,
  repoVentasHistoricas,
} from "../datos/repositorios";
import { anioDe, vendedoresDeSucursal } from "../dominio/reportes";
import { DialogoMetas } from "./dialogo-metas";
import { VistaEquipo } from "./vista-equipo";
import { VistaVendedor } from "./vista-vendedor";

type Vista = "equipo" | "vendedor";

function CargandoTablero() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <Skeleton className="h-24 w-full rounded-lg" />
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Skeleton className="h-48 rounded-lg" />
        <Skeleton className="h-72 rounded-lg" />
      </div>
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  );
}

/**
 * Vendedores y metas (decisión 7): quien ve al equipo tiene la vista del equipo
 * y puede abrir la de cualquier vendedor; un vendedor ve solo la suya.
 */
export function PantallaVendedores() {
  const facturas = useLista(repoFacturasVenta);
  const historicas = useLista(repoVentasHistoricas);
  const pedidos = useLista(repoPedidos);
  const metas = useLista(repoMetas);
  const usuarios = useLista(repoUsuarios);
  const clientes = useLista(repoClientes);
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const { usuarioId, verEquipo } = useAlcanceVentas();
  const hoy = hoyReal();
  const anio = anioDe(hoy);

  const [vista, setVista] = useState<Vista>("equipo");
  const [elegidoId, setElegidoId] = useState<string | undefined>(undefined);
  const [editandoMetas, setEditandoMetas] = useState(false);

  const vendedores = useMemo(
    () => vendedoresDeSucursal(usuarios.datos, sucursalActivaId),
    [usuarios.datos, sucursalActivaId],
  );
  const todosLosVendedores = useMemo(
    () => vendedoresDeSucursal(usuarios.datos, null),
    [usuarios.datos],
  );

  const error =
    facturas.error ??
    historicas.error ??
    pedidos.error ??
    metas.error ??
    usuarios.error ??
    clientes.error;
  const cargando =
    facturas.cargando ||
    historicas.cargando ||
    pedidos.cargando ||
    metas.cargando ||
    usuarios.cargando ||
    clientes.cargando;

  const vistaActual: Vista = verEquipo ? vista : "vendedor";
  const vendedorId = verEquipo ? (elegidoId ?? vendedores[0]?.id) : usuarioId;
  const vendedor = usuarios.datos.find((u) => u.id === vendedorId);

  function abrirVendedor(id: string) {
    setElegidoId(id);
    setVista("vendedor");
  }

  function contenido() {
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
      return <CargandoTablero />;
    }
    if (vistaActual === "equipo") {
      return (
        <VistaEquipo
          facturas={facturas.datos}
          historicas={historicas.datos}
          pedidos={pedidos.datos}
          metas={metas.datos}
          usuarios={usuarios.datos}
          clientes={clientes.datos}
          sucursalActivaId={sucursalActivaId}
          hoy={hoy}
          onAbrirVendedor={abrirVendedor}
        />
      );
    }
    if (!vendedorId) {
      return null;
    }
    return (
      <VistaVendedor
        vendedorId={vendedorId}
        nombre={vendedor?.nombre ?? "el vendedor"}
        esPropia={vendedorId === usuarioId}
        facturas={facturas.datos}
        historicas={historicas.datos}
        pedidos={pedidos.datos}
        metas={metas.datos}
        clientes={clientes.datos}
        hoy={hoy}
      />
    );
  }

  return (
    <>
      <PageHeader
        titulo="Vendedores y metas"
        descripcion={
          verEquipo
            ? "Venta del equipo contra su meta, por vendedor y por cliente."
            : "Tu venta contra tu meta, mes a mes."
        }
        acciones={
          <SoloConPermiso permiso="ventas.vendedores.editar-metas">
            <Button variant="outline" onClick={() => setEditandoMetas(true)}>
              <Target aria-hidden />
              Editar metas
            </Button>
          </SoloConPermiso>
        }
      />

      {verEquipo ? (
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl<Vista>
            etiqueta="Vista"
            valor={vista}
            onChange={setVista}
            opciones={[
              { valor: "equipo", etiqueta: "Equipo" },
              { valor: "vendedor", etiqueta: "Por vendedor" },
            ]}
          />
          {vista === "vendedor" ? (
            <div className="w-64">
              <SelectorBuscable
                id="vendedores-elegido"
                opciones={vendedores.map((v) => ({ valor: v.id, etiqueta: v.nombre }))}
                valor={vendedorId}
                onChange={setElegidoId}
                marcador="Elegir vendedor"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {contenido()}

      <SoloConPermiso permiso="ventas.vendedores.editar-metas">
        <DialogoMetas
          abierto={editandoMetas}
          onAbiertoChange={setEditandoMetas}
          metas={metas.datos}
          vendedores={todosLosVendedores}
          anioActual={anio}
        />
      </SoloConPermiso>
    </>
  );
}
