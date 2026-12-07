"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, FileText, FileX, PackageCheck, ReceiptText } from "lucide-react";

import {
  BarraProgreso,
  BotonImprimir,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  HojaDocumento,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ETIQUETA_UNIDAD, repoProductos, repoProveedores } from "@/modulos/catalogos";
import {
  ETIQUETA_ESTADO_CUENTA,
  TONO_ESTADO_CUENTA,
  estadoDeCuenta,
  repoCuentasPorPagar,
} from "@/modulos/finanzas";
import { repoAlmacenes } from "@/modulos/inventario";
import { repoProyectos } from "@/modulos/proyectos";
import { RAIZ_CONSULTAS, useElemento, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { TASA_IVA } from "@/nucleo/dinero";
import { hoy } from "@/nucleo/fechas";
import {
  formatFecha,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { useModuloActivo } from "@/nucleo/modulos/configuracion";
import { repoEmpresas, repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { RenglonImporte } from "../comun/piezas";
import {
  ETIQUETA_ESTADO_ORDEN,
  TONO_ESTADO_ORDEN,
  avanceDeRecepcion,
  estadoDeOrden,
  pendientePorRecibir,
  totalesDeOrden,
} from "../dominio/compras";
import {
  repoOrdenesCompra,
  repoRecepciones,
  repoRequisiciones,
} from "../datos/repositorios";
import { anularFacturaDeOrden, cancelarOrden } from "../datos/servicios";
import { DialogoFactura } from "./dialogo-factura";
import { DialogoRecepcion } from "./dialogo-recepcion";

function VolverALista() {
  return (
    <Link href="/compras/ordenes" className={buttonVariants({ variant: "outline" })}>
      <ArrowLeft aria-hidden />
      Volver a órdenes
    </Link>
  );
}

function CargandoDetalle() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-72" />
        <Skeleton className="h-4 w-56" />
      </div>
      <Skeleton className="mx-auto h-[720px] w-full max-w-[816px] rounded-lg" />
    </div>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-xs font-medium text-texto-secundario">{titulo}</p>
      <div className="space-y-0.5 text-sm">{children}</div>
    </div>
  );
}

/**
 * Detalle de una orden de compra en su propia ruta: hoja imprimible con
 * empresa, proveedor, partidas (pedido, recibido y pendiente) y totales, las
 * recepciones y las acciones según su estado y los permisos.
 */
export function DetalleOrden({ ordenId }: { ordenId: string }) {
  const consultaOrden = useElemento(repoOrdenesCompra, ordenId);
  const proveedores = useLista(repoProveedores);
  const productos = useLista(repoProductos);
  const almacenes = useLista(repoAlmacenes);
  const proyectos = useLista(repoProyectos);
  const recepciones = useLista(repoRecepciones);
  const requisiciones = useLista(repoRequisiciones);
  const cuentas = useLista(repoCuentasPorPagar);
  const empresas = useLista(repoEmpresas);
  const sucursales = useLista(repoSucursales);
  const usuarios = useLista(repoUsuarios);
  const conProyectos = useModuloActivo("proyectos");
  const conFinanzas = useModuloActivo("finanzas");
  const puedeRecibir = usePermiso("compras.ordenes.recibir");
  const puedeEditar = usePermiso("compras.ordenes.editar");
  const puedeCancelar = usePermiso("compras.ordenes.cancelar");
  const puedeVerCuentas = usePermiso("finanzas.cuentas-por-pagar.ver");
  const puedeVerRequisiciones = usePermiso("compras.requisiciones.ver");
  const clienteConsultas = useQueryClient();
  const fechaHoy = hoy();
  const [dialogo, setDialogo] = useState<
    "recibir" | "factura" | "anular" | "cancelar" | null
  >(null);

  const anular = useMutacion({
    ejecutar: (id: string) => anularFacturaDeOrden(id),
    exito: "Factura anulada: la cuenta por pagar quedó cancelada.",
  });
  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarOrden(id),
    exito: (salida) => `Orden ${salida.folio} cancelada.`,
  });

  const listas = [
    proveedores,
    productos,
    almacenes,
    proyectos,
    recepciones,
    requisiciones,
    cuentas,
    empresas,
    sucursales,
    usuarios,
  ];
  const error =
    consultaOrden.error ??
    listas.find((consulta) => consulta.error !== null)?.error ??
    null;
  const cargando = consultaOrden.cargando || listas.some((consulta) => consulta.cargando);
  const orden = consultaOrden.dato;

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
  if (!orden) {
    return (
      <div className="rounded-lg border border-borde bg-superficie">
        <EmptyState
          icono={FileX}
          titulo="No encontramos esta orden de compra"
          descripcion="Puede que no exista o que sea de otra sucursal. Revisa la sucursal elegida en la barra superior."
          accion={<VolverALista />}
        />
      </div>
    );
  }

  const estado = estadoDeOrden(orden);
  const totales = totalesDeOrden(orden);
  const pendientes = pendientePorRecibir(orden);
  const avance = avanceDeRecepcion(orden);
  const proveedor = proveedores.datos.find((p) => p.id === orden.proveedorId);
  const almacen = almacenes.datos.find((a) => a.id === orden.almacenId);
  const proyecto = orden.proyectoId
    ? proyectos.datos.find((p) => p.id === orden.proyectoId)
    : undefined;
  const sucursal = sucursales.datos.find((s) => s.id === orden.sucursalId);
  const empresa = empresas.datos.find((e) => e.id === sucursal?.empresaId);
  const requisicion = orden.requisicionId
    ? requisiciones.datos.find((r) => r.id === orden.requisicionId)
    : undefined;
  const cuenta = orden.cuentaPorPagarId
    ? cuentas.datos.find((c) => c.id === orden.cuentaPorPagarId)
    : undefined;
  const propias = recepciones.datos
    .filter((r) => r.ordenId === orden.id)
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));
  const porProducto = new Map(productos.datos.map((p) => [p.id, p]));
  const nombreDe = (usuarioId: string) =>
    usuarios.datos.find((u) => u.id === usuarioId)?.nombre ?? "Usuario sin registro";
  const nombreProveedor = proveedor?.nombre ?? "Proveedor sin registro";
  const descripcionDe = (partidaId: string) =>
    orden.partidas.find((p) => p.id === partidaId)?.descripcion ?? partidaId;
  const conRecepciones =
    propias.length > 0 || orden.partidas.some((p) => p.cantidadRecibida > 0);
  const cerrarDialogo = (abrir: boolean) => !abrir && setDialogo(null);

  const enlaceCuentas = conFinanzas && puedeVerCuentas;
  const datoFactura = cuenta ? (
    <span className="inline-flex flex-wrap items-center gap-2">
      {enlaceCuentas ? (
        <Link
          href="/finanzas/cuentas-por-pagar"
          className="font-mono text-marca underline-offset-4 hover:underline"
        >
          {cuenta.folio}
        </Link>
      ) : (
        <span className="font-mono">{cuenta.folio}</span>
      )}
      <StatusChip
        tono={TONO_ESTADO_CUENTA[estadoDeCuenta(cuenta, fechaHoy)]}
        etiqueta={ETIQUETA_ESTADO_CUENTA[estadoDeCuenta(cuenta, fechaHoy)]}
      />
    </span>
  ) : orden.cuentaPorPagarId ? (
    <span className="text-texto-secundario">Registrada en otra sucursal</span>
  ) : (
    <span className="text-texto-secundario">Sin factura del proveedor</span>
  );

  const acciones = (
    <div data-no-imprimir className="flex flex-wrap gap-2">
      <BotonImprimir />
      {puedeCancelar && !orden.cancelada && !conRecepciones ? (
        <Button variant="destructive" onClick={() => setDialogo("cancelar")}>
          <Ban aria-hidden />
          Cancelar
        </Button>
      ) : null}
      {puedeEditar && orden.cuentaPorPagarId ? (
        <Button variant="destructive" onClick={() => setDialogo("anular")}>
          <FileX aria-hidden />
          Anular factura
        </Button>
      ) : null}
      {puedeEditar && estado === "RECIBIDA" && !orden.cuentaPorPagarId ? (
        <Button onClick={() => setDialogo("factura")}>
          <ReceiptText aria-hidden />
          Registrar factura del proveedor
        </Button>
      ) : null}
      {puedeRecibir && (estado === "EMITIDA" || estado === "RECIBIDA_PARCIAL") ? (
        <Button onClick={() => setDialogo("recibir")}>
          <PackageCheck aria-hidden />
          Recibir
        </Button>
      ) : null}
    </div>
  );

  return (
    <>
      <div data-no-imprimir>
        <PageHeader
          titulo={`Orden ${orden.folio}`}
          descripcion={
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{nombreProveedor}</span>
              <StatusChip
                tono={TONO_ESTADO_ORDEN[estado]}
                etiqueta={ETIQUETA_ESTADO_ORDEN[estado]}
              />
            </span>
          }
          acciones={acciones}
        />
      </div>

      <div
        data-no-imprimir
        className="grid gap-4 rounded-lg border border-borde bg-superficie p-4 sm:grid-cols-3"
      >
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-texto-secundario">Avance de recepción</p>
          <BarraProgreso
            valor={avance}
            tono={estado === "RECIBIDA" ? "verde" : "marca"}
            etiqueta={`Recibido ${formatPorcentaje(avance, 0)} del importe`}
          />
          <p className="text-xs text-texto-secundario tabular-nums">
            {formatPorcentaje(avance, 0)} del importe
          </p>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-texto-secundario">
            Factura del proveedor
          </p>
          <div className="text-sm">{datoFactura}</div>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-texto-secundario">Requisición</p>
          <div className="text-sm">
            {requisicion ? (
              puedeVerRequisiciones ? (
                <Link
                  href="/compras/requisiciones"
                  className="font-mono text-marca underline-offset-4 hover:underline"
                >
                  {requisicion.folio}
                </Link>
              ) : (
                <span className="font-mono">{requisicion.folio}</span>
              )
            ) : (
              <span className="text-texto-secundario">Orden directa</span>
            )}
          </div>
        </div>
      </div>

      <HojaDocumento
        titulo="Orden de compra"
        subtitulo={<span className="font-mono">{orden.folio}</span>}
        meta={[
          { etiqueta: "Fecha", valor: formatFecha(orden.fecha) },
          {
            etiqueta: "Entrega",
            valor: orden.fechaEntrega ? formatFecha(orden.fechaEntrega) : "Por acordar",
          },
          { etiqueta: "Estado", valor: ETIQUETA_ESTADO_ORDEN[estado] },
        ]}
        pie={
          <div className="space-y-1">
            <p>
              Emitida por {nombreDe(orden.emitidaPor)}. Importes en pesos mexicanos; el
              IVA se desglosa al final.
            </p>
            {orden.notas ? <p className="whitespace-pre-line">{orden.notas}</p> : null}
          </div>
        }
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <Bloque titulo="Comprador">
            <p className="font-medium">
              {empresa?.razonSocial ?? "Empresa sin registro"}
            </p>
            {empresa ? <p className="font-mono text-xs">{empresa.rfc}</p> : null}
            {sucursal ? <p className="text-texto-secundario">{sucursal.nombre}</p> : null}
          </Bloque>
          <Bloque titulo="Proveedor">
            <p className="font-medium">{nombreProveedor}</p>
            {proveedor ? <p className="font-mono text-xs">{proveedor.rfc}</p> : null}
            {proveedor?.contacto ? (
              <p className="text-texto-secundario">{proveedor.contacto}</p>
            ) : null}
            {proveedor?.correo || proveedor?.telefono ? (
              <p className="text-texto-secundario">
                {[proveedor.correo, proveedor.telefono].filter(Boolean).join(" · ")}
              </p>
            ) : null}
          </Bloque>
          <Bloque titulo="Entregar en">
            <p className="font-medium">
              {almacen ? `${almacen.clave} · ${almacen.nombre}` : "Almacén sin registro"}
            </p>
            {almacen?.ubicacion ? (
              <p className="text-texto-secundario">{almacen.ubicacion}</p>
            ) : null}
          </Bloque>
          {conProyectos ? (
            <Bloque titulo="Proyecto">
              <p className={proyecto ? "font-medium" : "text-texto-secundario"}>
                {proyecto ? `${proyecto.clave} · ${proyecto.nombre}` : "Sin proyecto"}
              </p>
            </Bloque>
          ) : null}
        </div>

        <div className="mt-6 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Descripción</TableHead>
                <TableHead>Unidad</TableHead>
                <TableHead className="text-right">Pedido</TableHead>
                <TableHead className="text-right">Recibido</TableHead>
                <TableHead className="text-right">Pendiente</TableHead>
                <TableHead className="text-right">Costo</TableHead>
                <TableHead className="text-right">Importe</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orden.partidas.map((partida, i) => {
                const producto = partida.productoId
                  ? porProducto.get(partida.productoId)
                  : undefined;
                return (
                  <TableRow key={partida.id}>
                    <TableCell className="max-w-72">
                      <span className="block truncate">{partida.descripcion}</span>
                      {producto ? (
                        <span className="font-mono text-xs text-texto-secundario">
                          {producto.clave}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>{ETIQUETA_UNIDAD[partida.unidad]}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumero(partida.cantidad)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumero(partida.cantidadRecibida)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumero(pendientes[i]?.pendiente ?? 0)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoneda(partida.costoUnitario)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatMoneda(partida.cantidad * partida.costoUnitario)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="mt-4 ml-auto flex w-full max-w-72 flex-col gap-1">
          <RenglonImporte etiqueta="Subtotal">
            {formatMoneda(totales.subtotal)}
          </RenglonImporte>
          <RenglonImporte etiqueta={`IVA ${formatPorcentaje(TASA_IVA, 0)}`}>
            {formatMoneda(totales.iva)}
          </RenglonImporte>
          <RenglonImporte etiqueta="Total" fuerte>
            {formatMoneda(totales.total)}
          </RenglonImporte>
        </div>
      </HojaDocumento>

      <div data-no-imprimir className="mx-auto w-full max-w-[816px]">
        <SectionCard titulo={`Recepciones (${formatNumero(propias.length)})`}>
          {propias.length === 0 ? (
            <p className="text-sm text-texto-secundario">
              Todavía no se recibe nada de esta orden.
            </p>
          ) : (
            <ol className="divide-y divide-borde">
              {propias.map((recepcion) => (
                <li key={recepcion.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                  <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-texto">
                      {formatFecha(recepcion.fecha)} · {nombreDe(recepcion.recibidoPor)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-texto-secundario">
                      <FileText aria-hidden className="size-3.5" />
                      {recepcion.lineas.filter((l) => l.cantidad > 0).length} partidas
                    </span>
                  </p>
                  <ul className="text-sm text-texto-secundario">
                    {recepcion.lineas
                      .filter((linea) => linea.cantidad > 0)
                      .map((linea) => (
                        <li key={linea.partidaId} className="flex justify-between gap-3">
                          <span className="truncate">
                            {descripcionDe(linea.partidaId)}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {formatNumero(linea.cantidad)}
                          </span>
                        </li>
                      ))}
                  </ul>
                  {recepcion.notas ? (
                    <p className="text-xs text-texto-terciario">{recepcion.notas}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </SectionCard>
      </div>

      <DialogoRecepcion
        abierto={dialogo === "recibir"}
        onAbiertoChange={cerrarDialogo}
        orden={orden}
        almacen={almacen}
      />
      <DialogoFactura
        abierto={dialogo === "factura"}
        onAbiertoChange={cerrarDialogo}
        orden={orden}
        proveedor={nombreProveedor}
      />
      <DialogoConfirmar
        abierto={dialogo === "anular"}
        onAbiertoChange={cerrarDialogo}
        destructivo
        titulo={`¿Anular la factura del proveedor de la orden ${orden.folio}?`}
        descripcion="Su cuenta por pagar se cancela y la orden vuelve a quedar recibida sin factura. Si la cuenta ya tiene pagos, primero hay que anularlos en Finanzas."
        textoConfirmar="Anular factura"
        onConfirmar={async () => {
          const resultado = await anular.ejecutar(orden.id);
          if (resultado.ok) {
            setDialogo(null);
          }
        }}
      />
      <DialogoConfirmar
        abierto={dialogo === "cancelar"}
        onAbiertoChange={cerrarDialogo}
        destructivo
        titulo={`¿Cancelar la orden ${orden.folio}?`}
        descripcion="Ya no se podrá recibir ni facturar. Solo se cancela una orden sin recepciones."
        textoConfirmar="Cancelar orden"
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(orden.id);
          if (resultado.ok) {
            setDialogo(null);
          }
        }}
      />
    </>
  );
}
