"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import {
  Ban,
  FileSearch,
  FileSignature,
  HandCoins,
  Lock,
  Pencil,
  Send,
  ShieldAlert,
} from "lucide-react";

import {
  AccionesFormulario,
  CampoFormulario,
  CampoMoneda,
  DialogoConfirmar,
  GaleriaEvidencia,
  MoneyAmount,
  PageHeader,
  SectionCard,
  SegmentedControl,
  SelectorBuscable,
  StatusChip,
  Timeline,
  type EventoTimeline,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ETIQUETA_TIPO_PERSONA, repoClientes, type Cliente } from "@/modulos/catalogos";
import { repoContratos, repoLocales, repoPlazas } from "@/modulos/inmuebles";
import { autorizacionVigente, repoAutorizaciones } from "@/nucleo/autorizaciones";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { ahora as ahoraReal, hoy as hoyReal } from "@/nucleo/fechas";
import {
  formatFecha,
  formatMomento,
  formatMoneda,
  formatNumero,
  formatPorcentaje,
} from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import { cn } from "@/lib/utils";

import { ETIQUETA_GIRO } from "../../dominio/ocupacion";
import {
  ETIQUETA_ORIGEN_DE_PROSPECTO,
  campanaDeCotizacion,
} from "../../operacion/dominio/campanas";
import { repoCampanas } from "../../operacion/datos/repositorios";
import { describirRegla } from "../../dominio/precios";
import { TIPO_EXCEPCION } from "../dominio/excepcion";
import { repoCotizaciones } from "../datos/repositorios";
import {
  cancelarCotizacion,
  entregarDocumento,
  enviarCotizacion,
  generarContrato,
  quitarDocumento,
  registrarOferta,
  solicitarExcepcion,
} from "../datos/servicios";
import { contratoDesbloqueado, evaluarCandados } from "../dominio/candados";
import {
  DOCUMENTOS_REQUERIDOS,
  ETIQUETA_DOCUMENTO,
  ETIQUETA_ESTADO_COTIZACION,
  ETIQUETA_SITUACION_EXCEPCION,
  HORAS_APARTADO,
  TONO_ESTADO_COTIZACION,
  TONO_SITUACION_EXCEPCION,
  apartadoVigente,
  cotizacionAbierta,
  cotizacionesVisibles,
  derivarPasos,
  diferenciaContraAnterior,
  nombreDestinatario,
  resumenEconomico,
  situacionExcepcion,
  tipoPersonaDe,
  type EstadoPaso,
  type PasoCotizacion,
} from "../dominio/cotizacion";
import type { CotizacionRenta, TipoDocumentoExpediente } from "../dominio/tipos";
import { DialogoExcepcion } from "../dialogo-excepcion";
import {
  CargandoDetalle,
  Dato,
  DetalleVacio,
  ErrorDeDatos,
  SinDato,
  VolverA,
  useAlcanceCotizaciones,
} from "../piezas";
import { DialogoReenviar } from "./dialogo-reenviar";
import { FormularioCotizacion } from "./editor-cotizacion";
import { esquemaOferta, type OfertaFormulario } from "./esquemas";
import { PanelCandados } from "./panel-candados";

const ESTILO_PASO: Record<EstadoPaso, string> = {
  HECHO: "border-exito bg-exito-sutil text-texto",
  ACTUAL: "border-marca bg-superficie text-texto",
  PENDIENTE: "border-borde bg-superficie-hundida text-texto-secundario",
};

const VOLVER = { href: "/inmuebles/cotizaciones", texto: "Volver a cotizaciones" };

/** Los cinco pasos del proceso, en una tira. */
function Pasos({ pasos }: { pasos: readonly PasoCotizacion[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-5" aria-label="Pasos del proceso">
      {pasos.map((paso) => (
        <li
          key={paso.numero}
          aria-current={paso.estado === "ACTUAL" ? "step" : undefined}
          className={cn("rounded-md border px-3 py-2", ESTILO_PASO[paso.estado])}
        >
          <p className="text-xs text-texto-secundario">Paso {paso.numero}</p>
          <p className="font-medium">{paso.titulo}</p>
          <p className="truncate text-xs text-texto-secundario">{paso.nota}</p>
        </li>
      ))}
    </ol>
  );
}

/** Un documento del expediente: entregado o faltante, con su archivo. */
function DocumentoDelExpediente({
  cotizacion,
  tipo,
  editable,
}: {
  cotizacion: CotizacionRenta;
  tipo: TipoDocumentoExpediente;
  editable: boolean;
}) {
  const documento = cotizacion.expediente.find((d) => d.tipo === tipo);
  const marcar = useMutacion({
    ejecutar: () => entregarDocumento(cotizacion.id, tipo),
    exito: `${ETIQUETA_DOCUMENTO[tipo]} entregado.`,
  });
  const quitar = useMutacion({
    ejecutar: () => quitarDocumento(cotizacion.id, tipo),
    exito: `${ETIQUETA_DOCUMENTO[tipo]} quitado del expediente.`,
  });
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-texto">{ETIQUETA_DOCUMENTO[tipo]}</span>
        <StatusChip
          tono={documento ? "verde" : "ambar"}
          etiqueta={
            documento ? `Entregado el ${formatFecha(documento.entregadoEl)}` : "Falta"
          }
        />
        {editable ? (
          <span className="ml-auto flex gap-2">
            {documento ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void quitar.ejecutar(undefined)}
              >
                Quitar
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={marcar.pendiente}
                onClick={() => void marcar.ejecutar(undefined)}
              >
                Marcar entregado
              </Button>
            )}
          </span>
        ) : null}
      </div>
      {documento?.adjunto || editable ? (
        <GaleriaEvidencia
          adjuntos={documento?.adjunto ? [documento.adjunto] : []}
          vacio="Sin archivo adjunto."
          {...(editable
            ? {
                onAgregar: async (adjunto) => {
                  await entregarDocumento(cotizacion.id, tipo, adjunto);
                },
                ...(documento?.adjunto
                  ? {
                      onQuitar: async () => {
                        await entregarDocumento(cotizacion.id, tipo);
                      },
                    }
                  : {}),
              }
            : {})}
        />
      ) : null}
    </li>
  );
}

function DialogoOferta({
  cotizacion,
  abierto,
  onAbiertoChange,
}: {
  cotizacion: CotizacionRenta;
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const form = useForm<OfertaFormulario>({
    resolver: zodResolver(esquemaOferta),
    values: {
      rentaMensual: cotizacion.rentaMensual,
      plazoMeses: cotizacion.plazoMeses,
      mesesGracia: cotizacion.mesesGracia,
    },
  });
  const { errors } = form.formState;
  const guardar = useMutacion({
    ejecutar: (valores: OfertaFormulario) => registrarOferta(cotizacion.id, valores),
    exito: "Se registró la oferta nueva.",
  });
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar oferta</DialogTitle>
          <DialogDescription>
            La renegociación queda en el historial de ofertas de {cotizacion.folio}.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={form.handleSubmit(async (valores) => {
            const resultado = await guardar.ejecutar(valores);
            if (resultado.ok) onAbiertoChange(false);
          })}
        >
          <CampoFormulario
            etiqueta="Renta mensual"
            htmlFor="oferta-renta"
            requerido
            error={errors.rentaMensual?.message}
          >
            <Controller
              control={form.control}
              name="rentaMensual"
              render={({ field }) => (
                <CampoMoneda
                  id="oferta-renta"
                  valor={Number.isFinite(field.value) ? field.value : undefined}
                  onChange={(valor) => field.onChange(valor ?? Number.NaN)}
                  aria-invalid={errors.rentaMensual ? true : undefined}
                />
              )}
            />
          </CampoFormulario>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoFormulario
              etiqueta="Plazo (meses)"
              htmlFor="oferta-plazo"
              requerido
              error={errors.plazoMeses?.message}
            >
              <Input
                id="oferta-plazo"
                type="number"
                inputMode="numeric"
                min={1}
                max={60}
                {...form.register("plazoMeses", { valueAsNumber: true })}
              />
            </CampoFormulario>
            <CampoFormulario
              etiqueta="Meses de gracia"
              htmlFor="oferta-gracia"
              requerido
              error={errors.mesesGracia?.message}
            >
              <Input
                id="oferta-gracia"
                type="number"
                inputMode="numeric"
                min={0}
                {...form.register("mesesGracia", { valueAsNumber: true })}
              />
            </CampoFormulario>
          </div>
          <AccionesFormulario
            onCancelar={() => onAbiertoChange(false)}
            pendiente={guardar.pendiente}
            textoGuardar="Registrar oferta"
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

type ClienteDelContrato = "DEL_PROSPECTO" | "EXISTENTE";

/**
 * Genera el contrato (decisión 3): el prospecto se liga por RFC o se da de alta
 * como cliente; quien no puede dar de alta clientes elige uno existente.
 */
function DialogoGenerar({
  cotizacion,
  clientes,
  abierto,
  onAbiertoChange,
}: {
  cotizacion: CotizacionRenta;
  clientes: readonly Cliente[];
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}) {
  const router = useRouter();
  const puedeDarDeAlta = usePermiso("catalogos.clientes.crear");
  const esProspecto = cotizacion.destinatario.tipo === "PROSPECTO";
  const [eleccion, setEleccion] = useState<ClienteDelContrato>(
    puedeDarDeAlta ? "DEL_PROSPECTO" : "EXISTENTE",
  );
  const [clienteId, setClienteId] = useState<string | undefined>();
  const generar = useMutacion({
    ejecutar: (elegido: string | undefined) => generarContrato(cotizacion.id, elegido),
    exito: (contrato) => `Se generó el contrato ${contrato.folio}; queda en firma.`,
  });
  const requiereCliente = esProspecto && eleccion === "EXISTENTE";
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generar contrato</DialogTitle>
          <DialogDescription>
            Nace en firma con los términos de {cotizacion.folio}; la cotización queda con
            contrato generado y su apartado se suspende.
          </DialogDescription>
        </DialogHeader>
        {esProspecto ? (
          <div className="flex flex-col gap-3">
            {puedeDarDeAlta ? (
              <SegmentedControl<ClienteDelContrato>
                etiqueta="Cliente del contrato"
                valor={eleccion}
                onChange={setEleccion}
                opciones={[
                  { valor: "DEL_PROSPECTO", etiqueta: "Del prospecto" },
                  { valor: "EXISTENTE", etiqueta: "Cliente existente" },
                ]}
              />
            ) : null}
            {eleccion === "DEL_PROSPECTO" ? (
              <p className="text-texto-secundario">
                Si su RFC ya está en el catálogo se liga a ese cliente; si no, se da de
                alta. Sin RFC válido no se puede generar.
              </p>
            ) : (
              <CampoFormulario etiqueta="Cliente" htmlFor="generar-cliente" requerido>
                <SelectorBuscable
                  id="generar-cliente"
                  opciones={clientes
                    .filter((c) => c.activo)
                    .map((c) => ({
                      valor: c.id,
                      etiqueta: c.nombre,
                      descripcion: c.rfc,
                    }))}
                  valor={clienteId}
                  onChange={setClienteId}
                  marcador="Buscar cliente"
                />
              </CampoFormulario>
            )}
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onAbiertoChange(false)}>
            Volver
          </Button>
          <Button
            disabled={generar.pendiente || (requiereCliente && !clienteId)}
            onClick={async () => {
              const resultado = await generar.ejecutar(
                requiereCliente ? clienteId : undefined,
              );
              if (resultado.ok) {
                onAbiertoChange(false);
                router.push(`/inmuebles/contratos/${resultado.salida.folio}`);
              }
            }}
          >
            Generar contrato
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Detalle de una cotización (decisiones 5 a 11): pasos del proceso, los cinco
 * candados con su porqué, la diferencia contra el mínimo, el expediente con
 * sus archivos, el historial de ofertas, la excepción y las acciones según
 * candados y permisos. Una cotización ajena se abre como «sin acceso».
 */
export function DetalleCotizacion({ folio }: { folio: string }) {
  const { usuarioId, veTodas } = useAlcanceCotizaciones();
  const puedeEditar = usePermiso("inmuebles.cotizaciones.editar");
  const puedeSolicitar = usePermiso("inmuebles.excepciones.solicitar");
  const puedeGenerar = usePermiso("inmuebles.contratos.generar");
  const cotizaciones = useLista(repoCotizaciones);
  const locales = useLista(repoLocales);
  const plazas = useLista(repoPlazas);
  const contratos = useLista(repoContratos);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const autorizaciones = useLista(repoAutorizaciones);
  const campanas = useLista(repoCampanas);
  const [dialogo, setDialogo] = useState<
    | "editar"
    | "oferta"
    | "excepcion"
    | "generar"
    | "enviar"
    | "reenviar"
    | "cancelar"
    | null
  >(null);

  const enviar = useMutacion({
    ejecutar: (id: string) => enviarCotizacion(id),
    exito: (c) => `${c.folio} enviada: el local queda apartado ${HORAS_APARTADO} horas.`,
  });
  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarCotizacion(id),
    exito: (c) => `${c.folio} cancelada.`,
  });

  const listas = [
    cotizaciones,
    locales,
    plazas,
    contratos,
    clientes,
    usuarios,
    autorizaciones,
    campanas,
  ];
  const error = listas.find((l) => l.error)?.error ?? null;
  if (error) return <ErrorDeDatos error={error} />;
  if (listas.some((l) => l.cargando)) return <CargandoDetalle />;

  const cotizacion = cotizaciones.datos.find((c) => c.folio === folio);
  const local = locales.datos.find((l) => l.id === cotizacion?.localId);
  const plaza = plazas.datos.find((p) => p.id === local?.plazaId);
  if (!cotizacion || !local || !plaza) {
    return (
      <DetalleVacio
        icono={FileSearch}
        titulo="No encontramos esta cotización"
        descripcion="Puede que no exista o que sea de otra sucursal. Revisa la sucursal elegida en la barra superior."
        volver={VOLVER}
      />
    );
  }
  if (cotizacionesVisibles([cotizacion], usuarioId, veTodas).length === 0) {
    return (
      <DetalleVacio
        icono={Lock}
        titulo="Sin acceso a esta cotización"
        descripcion="La lleva otro vendedor. Solo quien genera contratos o resuelve excepciones ve todas."
        volver={VOLVER}
      />
    );
  }

  const hoy = hoyReal();
  const ahora = ahoraReal();
  const contratosDelLocal = contratos.datos.filter((c) => c.localId === local.id);
  const tipoPersona = tipoPersonaDe(cotizacion.destinatario, clientes.datos);
  const candados = evaluarCandados({
    cotizacion,
    local,
    contratosDelLocal,
    autorizaciones: autorizaciones.datos,
    tipoPersona,
    hoy,
    ahora,
  });
  const excepcion = autorizacionVigente(
    TIPO_EXCEPCION,
    cotizacion.id,
    autorizaciones.datos,
  );
  const situacion = excepcion ? situacionExcepcion(excepcion) : undefined;
  const contrato = contratos.datos
    .filter((c) => c.cotizacionId === cotizacion.id)
    .toSorted((a, b) => a.creadoEn.localeCompare(b.creadoEn))
    .at(-1);
  const arrendatario =
    nombreDestinatario(cotizacion.destinatario, clientes.datos) ??
    "Cliente no encontrado";
  const pasos = derivarPasos({
    arrendatario,
    cotizacion,
    candados,
    excepcionPendiente: excepcion?.estado === "PENDIENTE",
    contrato,
  });
  const resumen = resumenEconomico(cotizacion, local.precioMinimo);
  const abierta = cotizacionAbierta(cotizacion);
  const editable = abierta && puedeEditar;
  const precio = candados.find((c) => c.id === "PRECIO_MINIMO");
  const vendedor = usuarios.datos.find((u) => u.id === cotizacion.vendedorId);
  const { destinatario } = cotizacion;
  const cliente =
    destinatario.tipo === "CLIENTE"
      ? clientes.datos.find((c) => c.id === destinatario.clienteId)
      : undefined;
  const rfc =
    destinatario.tipo === "PROSPECTO" ? destinatario.prospecto.rfc : cliente?.rfc;
  const campanaId = campanaDeCotizacion(cotizacion);
  const campana = campanas.datos.find((c) => c.id === campanaId);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        titulo={`Cotización ${cotizacion.folio}`}
        descripcion={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>
              Local {local.codigo} · {plaza.nombre}
            </span>
            <StatusChip
              tono={TONO_ESTADO_COTIZACION[cotizacion.estado]}
              etiqueta={ETIQUETA_ESTADO_COTIZACION[cotizacion.estado]}
            />
          </span>
        }
        acciones={
          <>
            <VolverA href={VOLVER.href} texto="Cotizaciones" />
            {editable ? (
              <>
                <Button variant="outline" onClick={() => setDialogo("editar")}>
                  <Pencil aria-hidden />
                  Editar
                </Button>
                <Button variant="outline" onClick={() => setDialogo("oferta")}>
                  <HandCoins aria-hidden />
                  Registrar oferta
                </Button>
                {apartadoVigente(cotizacion, ahora) ? (
                  <Button variant="outline" onClick={() => setDialogo("reenviar")}>
                    <Send aria-hidden />
                    Reenviar cotización
                  </Button>
                ) : (
                  <Button onClick={() => setDialogo("enviar")}>
                    <Send aria-hidden />
                    {cotizacion.estado === "ENVIADA" ? "Volver a enviar" : "Enviar"}
                  </Button>
                )}
              </>
            ) : null}
            {abierta &&
            puedeSolicitar &&
            precio?.estado === "FALLA" &&
            situacion !== "POR_AUTORIZAR" &&
            situacion !== "POR_APLICAR" ? (
              <Button variant="outline" onClick={() => setDialogo("excepcion")}>
                <ShieldAlert aria-hidden />
                Solicitar excepción
              </Button>
            ) : null}
            {cotizacion.estado === "ENVIADA" && puedeGenerar ? (
              <Button
                disabled={!contratoDesbloqueado(candados)}
                title={
                  contratoDesbloqueado(candados)
                    ? undefined
                    : "Algún candado falla: revísalos abajo."
                }
                onClick={() => setDialogo("generar")}
              >
                <FileSignature aria-hidden />
                Generar contrato
              </Button>
            ) : null}
            {editable ? (
              <Button variant="destructive" onClick={() => setDialogo("cancelar")}>
                <Ban aria-hidden />
                Cancelar
              </Button>
            ) : null}
          </>
        }
      />

      <Pasos pasos={pasos} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-6">
          {abierta ? (
            <PanelCandados candados={candados} />
          ) : contrato ? (
            <SectionCard titulo="Contrato">
              <p>
                Generó el contrato{" "}
                <Link
                  href={`/inmuebles/contratos/${contrato.folio}`}
                  className={buttonVariants({ variant: "link" })}
                >
                  {contrato.folio}
                </Link>
                .
              </p>
            </SectionCard>
          ) : null}

          <SectionCard titulo="Términos y contra el mínimo">
            <dl>
              <Dato etiqueta="Renta mensual">
                <MoneyAmount valor={cotizacion.rentaMensual} />
              </Dato>
              <Dato etiqueta="Mínimo del local">
                <MoneyAmount valor={local.precioMinimo} />
                <span className="ml-2 text-texto-secundario">
                  lista <MoneyAmount valor={local.precioVigente} />
                </span>
              </Dato>
              <Dato etiqueta="Contra el mínimo">
                <span className="inline-flex flex-wrap items-center gap-2">
                  <MoneyAmount valor={resumen.diferenciaMinimo} conSigno />
                  <span className="text-texto-secundario tabular-nums">
                    {formatPorcentaje(resumen.diferenciaPct / 100)}
                  </span>
                  <span className="text-texto-secundario">
                    · <MoneyAmount valor={resumen.diferenciaPlazo} conSigno /> en el plazo
                  </span>
                </span>
              </Dato>
              <Dato etiqueta="Plazo">{formatNumero(cotizacion.plazoMeses)} meses</Dato>
              <Dato etiqueta="Inicio">{formatFecha(cotizacion.inicioContrato)}</Dato>
              <Dato etiqueta="Depósito">
                {formatNumero(cotizacion.depositoMeses)} meses ·{" "}
                <MoneyAmount valor={cotizacion.rentaMensual * cotizacion.depositoMeses} />
              </Dato>
              <Dato etiqueta="Gracia">{formatNumero(cotizacion.mesesGracia)} meses</Dato>
              <Dato etiqueta="Valor del plazo">
                <MoneyAmount valor={resumen.valorTotal} />
              </Dato>
              <Dato etiqueta="Primer pago">
                <MoneyAmount valor={resumen.primerPago} />
              </Dato>
              <Dato etiqueta="Regla pactada">
                {describirRegla(cotizacion.reglaPactada)}
              </Dato>
              <Dato etiqueta="Vigente hasta">{formatFecha(cotizacion.vigenteHasta)}</Dato>
              <Dato etiqueta="Apartado">
                {cotizacion.apartadoHasta ? (
                  <span>
                    Hasta el {formatMomento(cotizacion.apartadoHasta)}
                    {apartadoVigente(cotizacion, ahora) ? null : (
                      <span className="ml-2">
                        <StatusChip tono="ambar" etiqueta="Vencido" />
                      </span>
                    )}
                  </span>
                ) : (
                  <SinDato texto="Sin apartado" />
                )}
              </Dato>
            </dl>
          </SectionCard>

          <SectionCard titulo="Expediente">
            <ul className="divide-y divide-borde">
              {DOCUMENTOS_REQUERIDOS[tipoPersona].map((tipo) => (
                <DocumentoDelExpediente
                  key={tipo}
                  cotizacion={cotizacion}
                  tipo={tipo}
                  editable={editable}
                />
              ))}
            </ul>
          </SectionCard>
        </div>

        <div className="flex flex-col gap-6">
          <SectionCard titulo="Arrendatario">
            <dl>
              <Dato etiqueta="Nombre">{arrendatario}</Dato>
              <Dato etiqueta="Tipo">
                {destinatario.tipo === "PROSPECTO" ? "Prospecto" : "Cliente del catálogo"}{" "}
                · {ETIQUETA_TIPO_PERSONA[tipoPersona]}
              </Dato>
              <Dato etiqueta="RFC">
                {rfc ? <span className="font-mono">{rfc}</span> : <SinDato />}
              </Dato>
              {destinatario.tipo === "PROSPECTO" ? (
                <>
                  <Dato etiqueta="Contacto">
                    {destinatario.prospecto.contacto ?? <SinDato />}
                  </Dato>
                  <Dato etiqueta="Origen">
                    {destinatario.prospecto.origen ? (
                      ETIQUETA_ORIGEN_DE_PROSPECTO[destinatario.prospecto.origen]
                    ) : (
                      <SinDato />
                    )}
                  </Dato>
                  <Dato etiqueta="Campaña">
                    {campana?.nombre ?? campanaId ?? <SinDato />}
                  </Dato>
                </>
              ) : null}
              <Dato etiqueta="Nombre comercial">{cotizacion.nombreComercial}</Dato>
              <Dato etiqueta="Giro">{ETIQUETA_GIRO[cotizacion.giro]}</Dato>
              <Dato etiqueta="Aval o fianza">{cotizacion.aval ?? <SinDato />}</Dato>
              <Dato etiqueta="Vendedor">{vendedor?.nombre ?? cotizacion.vendedorId}</Dato>
            </dl>
          </SectionCard>

          <SectionCard titulo="Excepción de precio">
            {excepcion && situacion ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusChip
                    tono={TONO_SITUACION_EXCEPCION[situacion]}
                    etiqueta={ETIQUETA_SITUACION_EXCEPCION[situacion]}
                  />
                  <span className="text-texto-secundario">
                    {excepcion.importe === undefined
                      ? null
                      : `Renta de ${formatMoneda(excepcion.importe)}`}
                  </span>
                </div>
                <p className="text-texto-secundario">{excepcion.motivo}</p>
                <Link
                  href={`/bandeja/autorizaciones?id=${excepcion.id}`}
                  className={buttonVariants({ variant: "link" })}
                >
                  Ver {excepcion.folio} en la bandeja
                </Link>
              </div>
            ) : (
              <p className="text-texto-secundario">
                {precio?.estado === "FALLA"
                  ? "La renta está bajo el mínimo y no hay excepción: solicítala para poder generar el contrato."
                  : "No hace falta: la renta cumple el mínimo."}
              </p>
            )}
          </SectionCard>

          <SectionCard titulo="Historial de ofertas">
            <Timeline
              eventos={cotizacion.ofertas.map((oferta, i): EventoTimeline => {
                const diferencia = diferenciaContraAnterior(cotizacion.ofertas, i);
                const quien = usuarios.datos.find(
                  (u) => u.id === oferta.vendedorId,
                )?.nombre;
                return {
                  id: `${oferta.momento}-${i}`,
                  titulo: `${formatMoneda(oferta.rentaMensual)} a ${oferta.plazoMeses} meses${
                    oferta.mesesGracia > 0 ? ` con ${oferta.mesesGracia} de gracia` : ""
                  }`,
                  detalle: [
                    quien,
                    diferencia === null
                      ? "Oferta inicial"
                      : `${diferencia >= 0 ? "+" : ""}${formatMoneda(diferencia)} contra la anterior`,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                  fecha: oferta.momento.slice(0, 10),
                  tono: i === cotizacion.ofertas.length - 1 ? "azul" : "neutro",
                };
              })}
            />
          </SectionCard>
        </div>
      </div>

      <Dialog
        open={dialogo === "editar"}
        onOpenChange={(abierto) => setDialogo(abierto ? "editar" : null)}
      >
        <DialogContent ancho="lg">
          <DialogHeader>
            <DialogTitle>Editar {cotizacion.folio}</DialogTitle>
            <DialogDescription>
              Si cambian la renta, el plazo o la gracia, queda una oferta nueva en el
              historial.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[70vh] overflow-y-auto">
            <FormularioCotizacion
              cotizacion={cotizacion}
              onGuardada={() => setDialogo(null)}
              onCancelar={() => setDialogo(null)}
            />
          </div>
        </DialogContent>
      </Dialog>
      <DialogoOferta
        cotizacion={cotizacion}
        abierto={dialogo === "oferta"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "oferta" : null)}
      />
      <DialogoExcepcion
        descripcion={`La renta de ${formatMoneda(cotizacion.rentaMensual)} queda ${formatMoneda(-resumen.diferenciaMinimo)} bajo el mínimo del local ${local.codigo}.`}
        abierto={dialogo === "excepcion"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "excepcion" : null)}
        solicitar={(motivo) => solicitarExcepcion(cotizacion.id, motivo)}
      />
      <DialogoGenerar
        cotizacion={cotizacion}
        clientes={clientes.datos}
        abierto={dialogo === "generar"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "generar" : null)}
      />
      <DialogoConfirmar
        abierto={dialogo === "enviar"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "enviar" : null)}
        titulo={`Enviar ${cotizacion.folio}`}
        descripcion={`Vale 15 días y aparta el local ${local.codigo} durante ${HORAS_APARTADO} horas.`}
        textoConfirmar="Enviar"
        onConfirmar={async () => {
          const resultado = await enviar.ejecutar(cotizacion.id);
          if (resultado.ok) {
            setDialogo(null);
          }
        }}
      />
      <DialogoReenviar
        cotizacionId={cotizacion.id}
        datos={{
          cotizacion,
          destinatario: arrendatario,
          local: local.codigo,
          plaza: plaza.nombre,
        }}
        abierto={dialogo === "reenviar"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "reenviar" : null)}
      />
      <DialogoConfirmar
        abierto={dialogo === "cancelar"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "cancelar" : null)}
        titulo={`Cancelar ${cotizacion.folio}`}
        descripcion="La cotización queda cancelada y, si nadie más lo retiene, el local vuelve a disponible."
        textoConfirmar="Cancelar cotización"
        destructivo
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(cotizacion.id);
          if (resultado.ok) {
            setDialogo(null);
          }
        }}
      />
    </div>
  );
}
