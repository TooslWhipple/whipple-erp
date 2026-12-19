"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { Calculator, Plus, Send, ShieldCheck, Undo2 } from "lucide-react";

import {
  CampoFormulario,
  EmptyState,
  EstadoError,
  ListaDesplegable,
  MoneyAmount,
  MotivoDeshabilitado,
  PageHeader,
  SectionCard,
  SegmentedControl,
  SelectorBuscable,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  repoClientes,
  repoProductos,
  type Cliente,
  type Producto,
} from "@/modulos/catalogos";
import { cancelarSolicitud } from "@/nucleo/autorizaciones";
import { RAIZ_CONSULTAS, useConsulta, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal, sumarDias } from "@/nucleo/fechas";
import { formatCantidad, formatFecha, formatPorcentaje } from "@/nucleo/formato";
import { repoSucursales, repoUsuarios } from "@/nucleo/sesion/repositorios";
import type { Sucursal, Usuario } from "@/nucleo/sesion/tipos";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { DialogoMotivo } from "../comun/dialogo-motivo";
import { numeroCapturado } from "../comun/numeros";
import { repoProspectos } from "../datos/repositorios";
import { enviarCotizacion } from "../datos/servicios";
import {
  autocotizacionGuardada,
  solicitarAprobacionDeCotizacion,
  type AutocotizacionGuardada,
} from "../datos/servicios-aprobacion";
import {
  cotizacionesRecotizables,
  disponibilidadPorProducto,
  guardarAutocotizacion,
} from "../datos/servicios-cotizador";
import {
  VALIDEZ_COTIZACION_DIAS,
  resumenDelCotizador,
  type LineaDelCotizador,
} from "../dominio/cotizador";
import { TASAS_IVA_DOCUMENTO } from "../dominio/documentos";
import type { Prospecto } from "../dominio/tipos";
import { disponibilidadDeLineas, estadoDeAprobacionVisible } from "./agregados";
import { BloqueDescuento } from "./bloque-descuento";
import { BloqueDisponibilidad } from "./bloque-disponibilidad";
import { EditorLineas } from "./editor-lineas";
import {
  cotizadorVacio,
  entradaDeCotizador,
  esquemaCotizador,
  formularioDeAutocotizacion,
  type CotizadorFormulario,
} from "./esquemas";
import { IndicadoresCotizador } from "./indicadores-cotizador";

const RUTA = "/ventas/cotizador";

const OPCIONES_IVA = TASAS_IVA_DOCUMENTO.map((tasa) => ({
  valor: tasa,
  etiqueta: formatPorcentaje(tasa, 0),
}));

/**
 * Cotizador (sub-plan 13 del catálogo 88, decisiones 2 a 8 y 24 a 25): la
 * autocotización del vendedor con el catálogo, recalculada al teclear, que se
 * guarda como una cotización normal con su ficha. Con `?id=` abre una
 * guardada para ver su aprobación, solicitarla y enviarla.
 */
export function PantallaCotizador({ cotizacionId }: { cotizacionId?: string }) {
  const clienteConsultas = useQueryClient();
  const { usuario, sucursalActivaId } = useSesion();
  const clientes = useLista(repoClientes);
  const prospectos = useLista(repoProspectos);
  const productos = useLista(repoProductos);
  const sucursales = useLista(repoSucursales);
  const usuarios = useLista(repoUsuarios);
  const guardada = useConsulta(["ventas.cotizador", "guardada", cotizacionId], () =>
    cotizacionId ? autocotizacionGuardada(cotizacionId) : Promise.resolve(null),
  );
  const consultas = [clientes, prospectos, productos, sucursales, usuarios, guardada];
  const cargando = consultas.some((c) => c.cargando);
  const error = consultas.find((c) => c.error !== null)?.error ?? null;

  const productosActivos = productos.datos.filter((p) => p.activo);
  const sinCatalogo =
    productosActivos.length === 0 ||
    (clientes.datos.length === 0 && prospectos.datos.length === 0);

  return (
    <>
      <PageHeader
        titulo="Cotizador"
        descripcion="Arma la cotización con el catálogo: precio neto contra lista, margen contra objetivo y piso, y quién aprueba el descuento."
        acciones={
          cotizacionId ? (
            <SoloConPermiso permiso="ventas.cotizador.crear">
              <Link href={RUTA} className={buttonVariants({ variant: "outline" })}>
                <Plus aria-hidden />
                Nueva cotización
              </Link>
            </SoloConPermiso>
          ) : undefined
        }
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : cargando || usuario === undefined ? (
        <p className="text-sm text-texto-secundario">
          Cargando el catálogo y los clientes…
        </p>
      ) : sinCatalogo ? (
        <EmptyState
          icono={Calculator}
          titulo="Sin catálogo para cotizar"
          descripcion="Da de alta productos activos y al menos un cliente o prospecto para armar una cotización."
        />
      ) : cotizacionId && !guardada.datos ? (
        <EmptyState
          icono={Calculator}
          titulo="No se encontró la cotización"
          descripcion="No se armó en el cotizador o es de otra sucursal."
          accion={
            <Link href={RUTA} className={buttonVariants({ variant: "outline" })}>
              Abrir el cotizador
            </Link>
          }
        />
      ) : (
        <Cotizador
          // Al guardar cambia `actualizadoEn`: el formulario vuelve a nacer de lo guardado.
          key={
            guardada.datos
              ? `${guardada.datos.cotizacion.id}-${guardada.datos.cotizacion.actualizadoEn}`
              : "nueva"
          }
          usuario={usuario}
          sucursalActivaId={sucursalActivaId}
          clientes={clientes.datos}
          prospectos={prospectos.datos}
          productos={productosActivos}
          sucursales={sucursales.datos.filter((s) => s.activa)}
          vendedores={usuarios.datos.filter((u) => u.esVendedor && u.activo)}
          guardada={guardada.datos ?? undefined}
        />
      )}
    </>
  );
}

function Cotizador({
  usuario,
  sucursalActivaId,
  clientes,
  prospectos,
  productos,
  sucursales,
  vendedores,
  guardada,
}: {
  usuario: Usuario;
  sucursalActivaId: string | null;
  clientes: readonly Cliente[];
  prospectos: readonly Prospecto[];
  productos: readonly Producto[];
  sucursales: readonly Sucursal[];
  vendedores: readonly Usuario[];
  guardada?: AutocotizacionGuardada;
}) {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("ventas.cotizador.crear");
  // El tipo de cambio se exige solo con productos en dólares; el vendedor, solo si no cotiza uno.
  const esquema = esquemaCotizador({
    esVendedor: usuario.esVendedor,
    productosEnDolares: new Set(
      productos.filter((p) => p.moneda === "USD").map((p) => p.id),
    ),
  });
  // `defaultValues` se lee al montar: el `key` del padre lo vuelve a montar al guardar.
  const form = useForm<CotizadorFormulario>({
    resolver: zodResolver(esquema),
    defaultValues: guardada
      ? formularioDeAutocotizacion(guardada.cotizacion, guardada.ficha, productos)
      : cotizadorVacio(sucursalActivaId ?? usuario.sucursalId),
  });
  const { errors, isDirty, isSubmitted } = form.formState;
  const arregloLineas = useFieldArray({ control: form.control, name: "lineas" });
  const [
    destinatario,
    clienteId,
    baseId,
    tipoCambioCapturado,
    tasaIva,
    descuento,
    valoresLineas,
  ] = useWatch({
    control: form.control,
    name: [
      "destinatario",
      "clienteId",
      "baseId",
      "tipoCambio",
      "tasaIva",
      "descuento",
      "lineas",
    ],
  });
  const [omitidas, setOmitidas] = useState(0);
  const [pidiendo, setPidiendo] = useState(false);

  const porId = new Map(productos.map((p) => [p.id, p]));
  const tipoCambio = numeroCapturado(tipoCambioCapturado);
  const lineas: LineaDelCotizador[] = valoresLineas.flatMap((linea) => {
    const producto = porId.get(linea.productoId);
    return producto
      ? [
          {
            producto,
            cantidad: numeroCapturado(linea.cantidad),
            precioLista: linea.precioLista,
          },
        ]
      : [];
  });
  const resumen = resumenDelCotizador(lineas, descuento, tipoCambio, tasaIva);

  const idsInventariables = [
    ...new Set(lineas.filter((l) => l.producto.inventariable).map((l) => l.producto.id)),
  ].sort();
  const existencias = useConsulta(
    ["ventas.cotizador", "disponibilidad", baseId, idsInventariables.join(",")],
    () => disponibilidadPorProducto(idsInventariables, baseId),
  );
  const disponibilidad = disponibilidadDeLineas(lineas, existencias.datos ?? new Map());

  const recotizables = useConsulta(["ventas.cotizador", "recotizables", clienteId], () =>
    destinatario === "cliente" && clienteId
      ? cotizacionesRecotizables(clienteId)
      : Promise.resolve([]),
  );
  const anteriores = (recotizables.datos ?? []).filter(
    (r) => r.cotizacion.id !== guardada?.cotizacion.id,
  );

  const guardar = useMutacion({
    ejecutar: (formulario: CotizadorFormulario) =>
      guardarAutocotizacion(entradaDeCotizador(formulario), guardada?.cotizacion.id),
    exito: ({ cotizacion }) => `Cotización ${cotizacion.folio} guardada en borrador.`,
  });
  const solicitar = useMutacion({
    ejecutar: ({ cotizacionId, motivo }: { cotizacionId: string; motivo: string }) =>
      solicitarAprobacionDeCotizacion(cotizacionId, motivo),
    exito: (autorizacion) => `Autorización ${autorizacion.folio} solicitada.`,
  });
  const cancelar = useMutacion({
    ejecutar: (autorizacionId: string) => cancelarSolicitud(autorizacionId),
    exito: "Solicitud cancelada: ya puedes editar la cotización.",
  });
  const enviar = useMutacion({
    ejecutar: (id: string) => enviarCotizacion(id),
    exito: (cotizacion) => `Cotización ${cotizacion.folio} enviada al cliente.`,
  });

  const autorizacion = guardada?.aprobacion.autorizacion;
  const pendiente = autorizacion?.estado === "PENDIENTE" ? autorizacion : undefined;
  const motivoSucursal =
    sucursalActivaId === null
      ? "Elige una sucursal: la cotización se guarda y se envía desde la tuya."
      : undefined;
  const motivoEdicion = !puedeCrear
    ? "Tu rol consulta el cotizador; armar cotizaciones es del vendedor."
    : motivoSucursal
      ? motivoSucursal
      : guardada && guardada.cotizacion.estado !== "BORRADOR"
        ? "La cotización ya se envió: no se edita."
        : pendiente
          ? `La autorización ${pendiente.folio} está pendiente: cancela la solicitud para editar.`
          : undefined;
  const bloqueado = motivoEdicion !== undefined;
  const sinGuardar = guardada === undefined || isDirty;
  const estadoAprobacion = guardada
    ? estadoDeAprobacionVisible(
        autorizacion,
        guardada.aprobacion.resumen.pasos.length > 0,
        guardada.aprobacion.cubre,
      )
    : undefined;

  /**
   * El tipo de cambio se exige solo con productos en dólares: al agregar,
   * quitar o reemplazar líneas se revalida, una vez que se intentó guardar.
   */
  function revalidarTipoCambio() {
    if (isSubmitted) void form.trigger("tipoCambio");
  }

  async function guardarBorrador(valores: CotizadorFormulario) {
    const resultado = await guardar.ejecutar(valores);
    if (resultado.ok && !guardada) {
      router.replace(`${RUTA}?id=${resultado.salida.cotizacion.id}`);
    }
  }

  function recotizar(cotizacionId: string) {
    const elegida = anteriores.find((r) => r.cotizacion.id === cotizacionId);
    if (!elegida) return;
    form.setValue("recotizadaDeId", elegida.cotizacion.id, { shouldDirty: true });
    arregloLineas.replace(
      elegida.partidas.flatMap((partida) =>
        partida.productoId
          ? [
              {
                productoId: partida.productoId,
                cantidad: partida.cantidad,
                precioLista: partida.precioUnitario,
              },
            ]
          : [],
      ),
    );
    revalidarTipoCambio();
    setOmitidas(elegida.omitidas);
  }

  const vence = formatFecha(sumarDias(hoyReal(), VALIDEZ_COTIZACION_DIAS));
  const sucursalBase =
    sucursales.find((s) => s.id === baseId)?.nombre ?? "la sucursal que surte";
  const nombres = new Map(productos.map((p) => [p.id, `${p.clave} · ${p.descripcion}`]));
  const motivoRecotizar =
    destinatario !== "cliente" || !clienteId
      ? "Elige un cliente para ver sus cotizaciones anteriores."
      : recotizables.cargando
        ? "Buscando las cotizaciones anteriores del cliente…"
        : recotizables.error
          ? `No se pudieron leer las cotizaciones anteriores: ${recotizables.error.message}`
          : anteriores.length === 0
            ? "El cliente no tiene cotizaciones anteriores con productos del catálogo."
            : undefined;

  const exigeAprobacion =
    guardada !== undefined && guardada.aprobacion.resumen.pasos.length > 0;
  const motivoSolicitar =
    motivoSucursal ??
    (sinGuardar ? "Guarda los cambios antes de solicitar la autorización." : undefined);
  const motivoEnviar = motivoSucursal
    ? motivoSucursal
    : !guardada || !estadoAprobacion || sinGuardar
      ? "Guarda la cotización antes de enviarla."
      : guardada.cotizacion.estado !== "BORRADOR"
        ? "La cotización ya se envió."
        : !guardada.aprobacion.cubre
          ? `Falta la autorización: ${estadoAprobacion.etiqueta.toLowerCase()}.`
          : undefined;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="flex min-w-0 flex-col gap-4">
        {guardada && estadoAprobacion ? (
          <SectionCard
            titulo={`Cotización ${guardada.cotizacion.folio}`}
            extra={
              <StatusChip
                tono={estadoAprobacion.tono}
                etiqueta={estadoAprobacion.etiqueta}
              />
            }
          >
            <div className="flex flex-col gap-2 text-sm">
              <p className="text-texto-secundario">
                {guardada.cotizacion.estado === "BORRADOR"
                  ? "Borrador guardado."
                  : "Enviada al cliente."}{" "}
                {estadoAprobacion.detalle ?? ""}
              </p>
              {pendiente && pendiente.solicitadaPor === usuario.id ? (
                <div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={cancelar.pendiente}
                    onClick={() => void cancelar.ejecutar(pendiente.id)}
                  >
                    <Undo2 aria-hidden />
                    Cancelar la solicitud
                  </Button>
                </div>
              ) : null}
            </div>
          </SectionCard>
        ) : null}

        <SectionCard titulo="Datos de la cotización">
          <div className="grid gap-4 sm:grid-cols-2">
            {bloqueado ? null : (
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Controller
                  control={form.control}
                  name="destinatario"
                  // Cambiar de destinatario cambia qué campo se exige.
                  rules={{ deps: ["clienteId", "prospectoId"] }}
                  render={({ field }) => (
                    <SegmentedControl
                      etiqueta="Cotizar a"
                      opciones={[
                        { valor: "cliente", etiqueta: "Cliente" },
                        { valor: "prospecto", etiqueta: "Prospecto" },
                      ]}
                      valor={field.value}
                      onChange={(valor) => {
                        field.onChange(valor);
                        form.setValue("recotizadaDeId", "", { shouldDirty: true });
                      }}
                    />
                  )}
                />
              </div>
            )}
            {destinatario === "cliente" ? (
              <CampoFormulario
                etiqueta="Cliente"
                htmlFor="cotizador-cliente"
                requerido
                error={errors.clienteId?.message}
              >
                <Controller
                  control={form.control}
                  name="clienteId"
                  render={({ field }) => (
                    <SelectorBuscable
                      id="cotizador-cliente"
                      opciones={clientes
                        .filter((c) => c.activo)
                        .map((c) => ({
                          valor: c.id,
                          etiqueta: c.nombre,
                          descripcion: c.rfc,
                        }))}
                      valor={field.value || undefined}
                      onChange={(valor) => {
                        field.onChange(valor);
                        form.setValue("recotizadaDeId", "", { shouldDirty: true });
                        setOmitidas(0);
                      }}
                      marcador="Buscar cliente"
                      disabled={bloqueado}
                      aria-invalid={errors.clienteId ? true : undefined}
                    />
                  )}
                />
              </CampoFormulario>
            ) : (
              <CampoFormulario
                etiqueta="Prospecto"
                htmlFor="cotizador-prospecto"
                requerido
                error={errors.prospectoId?.message}
              >
                <Controller
                  control={form.control}
                  name="prospectoId"
                  render={({ field }) => (
                    <SelectorBuscable
                      id="cotizador-prospecto"
                      opciones={prospectos.map((p) => ({
                        valor: p.id,
                        etiqueta: p.empresa,
                        descripcion: p.contacto,
                      }))}
                      valor={field.value || undefined}
                      onChange={field.onChange}
                      marcador="Buscar prospecto"
                      disabled={bloqueado}
                      aria-invalid={errors.prospectoId ? true : undefined}
                    />
                  )}
                />
              </CampoFormulario>
            )}
            {usuario.esVendedor ? null : (
              <CampoFormulario
                etiqueta="Vendedor"
                htmlFor="cotizador-vendedor"
                requerido
                error={errors.vendedorId?.message}
              >
                <Controller
                  control={form.control}
                  name="vendedorId"
                  render={({ field }) => (
                    <SelectorBuscable
                      id="cotizador-vendedor"
                      opciones={vendedores.map((v) => ({
                        valor: v.id,
                        etiqueta: v.nombre,
                        descripcion: v.cargo,
                      }))}
                      valor={field.value || undefined}
                      onChange={field.onChange}
                      marcador="Buscar vendedor"
                      disabled={bloqueado}
                      aria-invalid={errors.vendedorId ? true : undefined}
                    />
                  )}
                />
              </CampoFormulario>
            )}
            <Controller
              control={form.control}
              name="baseId"
              render={({ field }) => (
                <ListaDesplegable
                  id="cotizador-base"
                  etiqueta="Sucursal que surte"
                  opciones={sucursales.map((s) => ({ valor: s.id, etiqueta: s.nombre }))}
                  valor={field.value}
                  onChange={field.onChange}
                  disabled={bloqueado}
                />
              )}
            />
            <CampoFormulario
              etiqueta="Tipo de cambio (pesos por dólar)"
              htmlFor="cotizador-tipo-cambio"
              error={errors.tipoCambio?.message}
            >
              <Input
                id="cotizador-tipo-cambio"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.01}
                className="text-right tabular-nums"
                aria-invalid={errors.tipoCambio ? true : undefined}
                disabled={bloqueado}
                {...form.register("tipoCambio", { valueAsNumber: true })}
              />
            </CampoFormulario>
            <Controller
              control={form.control}
              name="tasaIva"
              render={({ field }) => (
                <ListaDesplegable
                  id="cotizador-iva"
                  etiqueta="IVA"
                  opciones={OPCIONES_IVA}
                  valor={field.value}
                  onChange={field.onChange}
                  disabled={bloqueado}
                />
              )}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-texto-secundario">Validez</span>
              <span className="flex h-control items-center text-sm text-texto">
                {formatCantidad(VALIDEZ_COTIZACION_DIAS, "día", "días")}: vence el {vence}
              </span>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <CampoFormulario
                etiqueta="Recotizar desde el historial"
                htmlFor="cotizador-recotizar"
                ayuda={
                  omitidas > 0
                    ? `Se omitieron ${formatCantidad(omitidas, "partida sin producto", "partidas sin producto")} del catálogo.`
                    : "Copia las partidas con los precios que tenían; vuelve a pasar por la aprobación."
                }
              >
                <Controller
                  control={form.control}
                  name="recotizadaDeId"
                  render={({ field }) => (
                    <SelectorBuscable
                      id="cotizador-recotizar"
                      opciones={anteriores.map((r) => ({
                        valor: r.cotizacion.id,
                        etiqueta: `${r.cotizacion.folio} · ${formatFecha(r.cotizacion.fecha)}`,
                        descripcion: formatCantidad(
                          r.partidas.length,
                          "partida",
                          "partidas",
                        ),
                      }))}
                      valor={field.value || undefined}
                      onChange={recotizar}
                      marcador="Elegir una cotización anterior"
                      disabled={bloqueado || motivoRecotizar !== undefined}
                    />
                  )}
                />
              </CampoFormulario>
              {!bloqueado && motivoRecotizar ? (
                <MotivoDeshabilitado
                  id="cotizador-recotizar-motivo"
                  motivo={motivoRecotizar}
                />
              ) : null}
            </div>
          </div>
          {motivoEdicion ? (
            <div className="mt-3">
              <MotivoDeshabilitado id="cotizador-edicion-motivo" motivo={motivoEdicion} />
            </div>
          ) : null}
        </SectionCard>

        <SectionCard titulo="Productos">
          <div className="flex flex-col gap-4">
            <EditorLineas
              form={form}
              campos={arregloLineas.fields}
              valores={valoresLineas}
              onAgregar={() => arregloLineas.append({ productoId: "", cantidad: 1 })}
              onQuitar={(indice) => {
                arregloLineas.remove(indice);
                revalidarTipoCambio();
              }}
              productos={productos}
              tipoCambio={tipoCambio}
              motivoDeshabilitado={motivoEdicion}
            />
            <dl className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 self-end text-sm sm:min-w-64">
              <dt className="text-texto-secundario">Lista</dt>
              <dd className="text-right">
                <MoneyAmount valor={resumen.totales.subtotal} />
              </dd>
              <dt className="text-texto-secundario">Descuento</dt>
              <dd className="text-right">
                <MoneyAmount valor={-resumen.totales.descuento} />
              </dd>
              <dt className="text-texto-secundario">IVA</dt>
              <dd className="text-right">
                <MoneyAmount valor={resumen.totales.iva} />
              </dd>
              <dt className="font-medium text-texto">Total</dt>
              <dd className="text-right font-semibold">
                <MoneyAmount valor={resumen.totales.total} />
              </dd>
            </dl>
          </div>
        </SectionCard>

        <div className="flex flex-wrap items-start gap-3">
          {bloqueado ? null : (
            <Button
              disabled={guardar.pendiente}
              onClick={() => void form.handleSubmit(guardarBorrador)()}
            >
              Guardar borrador
            </Button>
          )}
          {guardada && exigeAprobacion && !guardada.aprobacion.cubre && !pendiente ? (
            <SoloConPermiso permiso="ventas.cotizador.crear">
              <div className="flex flex-col gap-1">
                <Button
                  variant="outline"
                  disabled={motivoSolicitar !== undefined || solicitar.pendiente}
                  aria-describedby={
                    motivoSolicitar ? "cotizador-solicitar-motivo" : undefined
                  }
                  onClick={() => setPidiendo(true)}
                >
                  <ShieldCheck aria-hidden />
                  Solicitar autorización
                </Button>
                {motivoSolicitar ? (
                  <MotivoDeshabilitado
                    id="cotizador-solicitar-motivo"
                    motivo={motivoSolicitar}
                  />
                ) : null}
              </div>
            </SoloConPermiso>
          ) : null}
          {guardada ? (
            <SoloConPermiso permiso="ventas.cotizaciones.editar">
              <div className="flex flex-col gap-1">
                <Button
                  variant="outline"
                  disabled={motivoEnviar !== undefined || enviar.pendiente}
                  aria-describedby={motivoEnviar ? "cotizador-enviar-motivo" : undefined}
                  onClick={() => void enviar.ejecutar(guardada.cotizacion.id)}
                >
                  <Send aria-hidden />
                  Enviar al cliente
                </Button>
                {motivoEnviar ? (
                  <MotivoDeshabilitado
                    id="cotizador-enviar-motivo"
                    motivo={motivoEnviar}
                  />
                ) : null}
              </div>
            </SoloConPermiso>
          ) : null}
        </div>
      </div>

      <aside
        className="flex min-w-0 flex-col gap-4"
        aria-label="Indicadores de la cotización"
      >
        <IndicadoresCotizador
          resumen={resumen}
          disponibilidad={disponibilidad}
          cargando={existencias.cargando}
          errorDisponibilidad={existencias.error}
        />
        <Controller
          control={form.control}
          name="descuento"
          render={({ field }) => (
            <BloqueDescuento
              porcentaje={field.value}
              onCambiar={field.onChange}
              resumen={resumen}
              motivoDeshabilitado={motivoEdicion}
            />
          )}
        />
        <BloqueDisponibilidad
          cargando={existencias.cargando}
          error={existencias.error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({
              queryKey: [RAIZ_CONSULTAS, "ventas.cotizador", "disponibilidad"],
            })
          }
          filas={disponibilidad.filas}
          nombres={nombres}
          sucursal={sucursalBase}
        />
      </aside>

      {guardada ? (
        <DialogoMotivo
          abierto={pidiendo}
          onCerrar={() => setPidiendo(false)}
          titulo="Solicitar autorización"
          descripcion={`El descuento de ${formatPorcentaje(guardada.aprobacion.resumen.ahorroContraLista)} y el margen de ${formatPorcentaje(guardada.aprobacion.resumen.margen)} piden la autorización de ${guardada.aprobacion.resumen.pasos.map((p) => p.etiqueta).join(" y ")}.`}
          marcador="Por qué se necesita este descuento"
          mensajeVacio="Escribe el motivo de la solicitud."
          tituloConfirmar="¿Enviar la solicitud?"
          descripcionConfirmar="La cotización no se podrá editar mientras la solicitud esté pendiente."
          textoConfirmar="Solicitar"
          onConfirmar={async (motivo) =>
            (await solicitar.ejecutar({ cotizacionId: guardada.cotizacion.id, motivo }))
              .ok
          }
        />
      ) : null}
    </div>
  );
}
