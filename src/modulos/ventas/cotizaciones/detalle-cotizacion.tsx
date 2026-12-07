"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Check, FileX, Pencil, Send, ShoppingCart, Trash2, X } from "lucide-react";

import {
  BotonImprimir,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  HojaDocumento,
  PageHeader,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes, repoProductos } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useElemento, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";
import { repoEmpresas, repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { DialogoMotivo } from "../comun/dialogo-motivo";
import { PartidasDeDocumento } from "../comun/hoja-partidas";
import { CargandoDocumento, VolverA, useAlcanceVentas } from "../comun/piezas";
import { repoCotizaciones, repoProspectos } from "../datos/repositorios";
import {
  aceptarCotizacion,
  crearPedidoDeCotizacion,
  eliminarCotizacion,
  enviarCotizacion,
  rechazarCotizacion,
} from "../datos/servicios";
import {
  ETIQUETA_ESTADO_COTIZACION,
  TONO_ESTADO_COTIZACION,
  estadoVisibleCotizacion,
  transicionValidaCotizacion,
} from "../dominio/documentos";
import { prospectoActivo } from "../dominio/prospectos";
import { visiblesPara } from "../dominio/visibilidad";
import { productosVendibles } from "./agregados";
import { DialogoCotizacion } from "./dialogo-cotizacion";

type Dialogo = "editar" | "eliminar" | "rechazar" | null;

/** Detalle imprimible de una cotización, con las acciones de su estado. */
export function DetalleCotizacion({ cotizacionId }: { cotizacionId: string }) {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const consulta = useElemento(repoCotizaciones, cotizacionId);
  const clientes = useLista(repoClientes);
  const prospectos = useLista(repoProspectos);
  const productos = useLista(repoProductos);
  const usuarios = useLista(repoUsuarios);
  const sucursales = useLista(repoSucursales);
  const empresas = useLista(repoEmpresas);
  const { usuarioId, verEquipo } = useAlcanceVentas();
  const puedeEditar = usePermiso("ventas.cotizaciones.editar");
  const puedeEliminar = usePermiso("ventas.cotizaciones.eliminar");
  const puedeCrearPedido = usePermiso("ventas.pedidos.crear");
  const hoy = hoyReal();
  const [dialogo, setDialogo] = useState<Dialogo>(null);

  const vendedores = useMemo(
    () => usuarios.datos.filter((u) => u.esVendedor),
    [usuarios.datos],
  );

  const enviar = useMutacion({
    ejecutar: enviarCotizacion,
    exito: "Cotización enviada.",
  });
  const aceptar = useMutacion({
    ejecutar: aceptarCotizacion,
    exito: "Cotización aceptada.",
  });
  const crearPedido = useMutacion({
    ejecutar: (id: string) => crearPedidoDeCotizacion(id),
    exito: (pedido) => `Pedido ${pedido.folio} creado.`,
  });
  const eliminar = useMutacion({
    ejecutar: eliminarCotizacion,
    exito: "Cotización eliminada.",
  });
  const rechazar = useMutacion({
    ejecutar: (entrada: { id: string; motivo: string }) =>
      rechazarCotizacion(entrada.id, entrada.motivo),
    exito: "Cotización rechazada.",
  });

  const error =
    consulta.error ??
    clientes.error ??
    prospectos.error ??
    productos.error ??
    usuarios.error ??
    sucursales.error ??
    empresas.error;
  const cargando =
    consulta.cargando ||
    clientes.cargando ||
    prospectos.cargando ||
    productos.cargando ||
    usuarios.cargando ||
    sucursales.cargando ||
    empresas.cargando;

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
    return <CargandoDocumento />;
  }
  const cotizacion = consulta.dato
    ? visiblesPara([consulta.dato], usuarioId, verEquipo)[0]
    : undefined;
  if (!cotizacion) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={FileX}
          titulo="No encontramos esta cotización"
          descripcion="Puede que no exista, que sea de otra sucursal o de otro vendedor. Revisa la sucursal elegida en la barra superior."
          accion={<VolverA href="/ventas/cotizaciones" texto="Volver a cotizaciones" />}
        />
      </div>
    );
  }

  const estado = estadoVisibleCotizacion(cotizacion, hoy);
  const cliente = clientes.datos.find((c) => c.id === cotizacion.clienteId);
  const prospecto = prospectos.datos.find((p) => p.id === cotizacion.prospectoId);
  const vendedor = usuarios.datos.find((u) => u.id === cotizacion.vendedorId);
  const sucursal = sucursales.datos.find((s) => s.id === cotizacion.sucursalId);
  const empresa =
    empresas.datos.find((e) => e.id === sucursal?.empresaId) ?? empresas.datos[0];
  const esBorrador = cotizacion.estado === "BORRADOR";
  const puedeAceptar = transicionValidaCotizacion(cotizacion, "ACEPTADA", hoy);
  const puedeRechazar = transicionValidaCotizacion(cotizacion, "RECHAZADA", hoy);

  return (
    <>
      <div data-no-imprimir>
        <PageHeader
          titulo={`Cotización ${cotizacion.folio}`}
          descripcion={
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>{cliente?.nombre ?? prospecto?.empresa ?? "Sin destinatario"}</span>
              <StatusChip
                tono={TONO_ESTADO_COTIZACION[estado]}
                etiqueta={ETIQUETA_ESTADO_COTIZACION[estado]}
              />
            </span>
          }
          acciones={
            <>
              <VolverA href="/ventas/cotizaciones" texto="Cotizaciones" />
              <BotonImprimir />
              {esBorrador && puedeEliminar ? (
                <Button variant="outline" onClick={() => setDialogo("eliminar")}>
                  <Trash2 aria-hidden />
                  Eliminar
                </Button>
              ) : null}
              {esBorrador && puedeEditar ? (
                <>
                  <Button variant="outline" onClick={() => setDialogo("editar")}>
                    <Pencil aria-hidden />
                    Editar
                  </Button>
                  <Button
                    disabled={enviar.pendiente}
                    onClick={() => void enviar.ejecutar(cotizacion.id)}
                  >
                    <Send aria-hidden />
                    Enviar
                  </Button>
                </>
              ) : null}
              {puedeRechazar && puedeEditar ? (
                <Button variant="outline" onClick={() => setDialogo("rechazar")}>
                  <X aria-hidden />
                  Rechazar
                </Button>
              ) : null}
              {puedeAceptar && puedeEditar ? (
                <Button
                  disabled={aceptar.pendiente}
                  onClick={() => void aceptar.ejecutar(cotizacion.id)}
                >
                  <Check aria-hidden />
                  Aceptar
                </Button>
              ) : null}
              {cotizacion.estado === "ACEPTADA" && puedeCrearPedido ? (
                <Button
                  disabled={crearPedido.pendiente}
                  onClick={async () => {
                    const resultado = await crearPedido.ejecutar(cotizacion.id);
                    if (resultado.ok) {
                      router.push("/ventas/pedidos");
                    }
                  }}
                >
                  <ShoppingCart aria-hidden />
                  Crear pedido
                </Button>
              ) : null}
            </>
          }
        />
      </div>

      <HojaDocumento
        titulo="Cotización"
        subtitulo={empresa ? `${empresa.razonSocial} · RFC ${empresa.rfc}` : undefined}
        meta={[
          {
            etiqueta: "Folio",
            valor: <span className="font-mono">{cotizacion.folio}</span>,
          },
          { etiqueta: "Fecha", valor: formatFecha(cotizacion.fecha) },
          { etiqueta: "Vigencia", valor: formatFecha(cotizacion.vigencia) },
          { etiqueta: "Vendedor", valor: vendedor?.nombre ?? "—" },
        ]}
        pie={
          <>
            Precios en pesos mexicanos. Válida hasta el {formatFecha(cotizacion.vigencia)}
            .{sucursal ? ` ${sucursal.nombre}, ${sucursal.ciudad}.` : null}
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <section className="space-y-1">
            <h2 className="text-xs font-medium text-texto-secundario">Para</h2>
            {cliente ? (
              <>
                <p className="font-medium">{cliente.nombre}</p>
                <p className="font-mono text-xs text-texto-secundario">
                  RFC {cliente.rfc}
                </p>
                {cliente.contacto ? (
                  <p className="text-texto-secundario">Atención: {cliente.contacto}</p>
                ) : null}
              </>
            ) : prospecto ? (
              <>
                <p className="font-medium">{prospecto.empresa}</p>
                <p className="text-texto-secundario">Atención: {prospecto.contacto}</p>
              </>
            ) : (
              <p className="text-texto-secundario">Sin destinatario</p>
            )}
          </section>
          <PartidasDeDocumento documento={cotizacion} />
          {cotizacion.notas ? (
            <section className="space-y-1">
              <h2 className="text-xs font-medium text-texto-secundario">Notas</h2>
              <p className="whitespace-pre-line">{cotizacion.notas}</p>
            </section>
          ) : null}
          {cotizacion.motivoRechazo ? (
            <section className="space-y-1" data-no-imprimir>
              <h2 className="text-xs font-medium text-texto-secundario">
                Motivo del rechazo
              </h2>
              <p>{cotizacion.motivoRechazo}</p>
            </section>
          ) : null}
        </div>
      </HojaDocumento>

      {esBorrador && usuarioId ? (
        <DialogoCotizacion
          abierto={dialogo === "editar"}
          onAbiertoChange={(abrir) => setDialogo(abrir ? "editar" : null)}
          cotizacion={cotizacion}
          clientes={clientes.datos.filter(
            (c) => c.activo || c.id === cotizacion.clienteId,
          )}
          prospectos={visiblesPara(prospectos.datos, usuarioId, verEquipo).filter(
            (p) => prospectoActivo(p) || p.id === cotizacion.prospectoId,
          )}
          productos={productosVendibles(productos.datos)}
          vendedores={vendedores}
          vendedorPorOmision={cotizacion.vendedorId}
          puedeElegirVendedor={verEquipo}
          hoy={hoy}
        />
      ) : null}
      <DialogoConfirmar
        abierto={dialogo === "eliminar"}
        onAbiertoChange={(abrir) => setDialogo(abrir ? "eliminar" : null)}
        destructivo
        titulo={`¿Eliminar el borrador ${cotizacion.folio}?`}
        descripcion="Se borra la cotización y sus partidas. No se puede deshacer."
        textoConfirmar="Eliminar borrador"
        onConfirmar={async () => {
          const resultado = await eliminar.ejecutar(cotizacion.id);
          if (resultado.ok) {
            setDialogo(null);
            router.push("/ventas/cotizaciones");
          }
        }}
      />
      <DialogoMotivo
        abierto={dialogo === "rechazar"}
        onCerrar={() => setDialogo(null)}
        titulo="Rechazar cotización"
        descripcion={`${cotizacion.folio} · ${cliente?.nombre ?? prospecto?.empresa ?? ""}`}
        marcador="Por qué la rechazó el cliente."
        mensajeVacio="Escribe el motivo del rechazo."
        tituloConfirmar={`¿Marcar ${cotizacion.folio} como rechazada?`}
        descripcionConfirmar="Ya no se podrá aceptar ni convertir en pedido."
        textoConfirmar="Rechazar cotización"
        onConfirmar={async (motivo) =>
          (await rechazar.ejecutar({ id: cotizacion.id, motivo })).ok
        }
      />
    </>
  );
}
