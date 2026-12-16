"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Ban,
  FileSearch,
  PenLine,
  Pencil,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";

import {
  BotonImprimir,
  DialogoConfirmar,
  MoneyAmount,
  PageHeader,
  SectionCard,
  StatusChip,
} from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { repoContratos, repoLocales, repoPlazas } from "@/modulos/inmuebles";
import { autorizacionVigente, repoAutorizaciones } from "@/nucleo/autorizaciones";
import { useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { formatFecha, formatMoneda, formatNumero } from "@/nucleo/formato";
import { repoEmpresas, repoSucursales } from "@/nucleo/sesion/repositorios";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { describirRegla } from "../../dominio/precios";
import { TIPO_EXCEPCION } from "../dominio/excepcion";
import { repoCotizaciones } from "../datos/repositorios";
import {
  cancelarContratoEnFirma,
  descartarRenovacion,
  enviarRenovacionAFirma,
  registrarFirma,
  solicitarExcepcionDeRenovacion,
} from "../datos/servicios";
import { evaluarCandadosRenovacion } from "../dominio/candados";
import {
  ETIQUETA_ESTADO_CONTRATO,
  TONO_ESTADO_CONTRATO,
  estadoVisibleContrato,
  mesesDeContrato,
  renovable,
  renovacionDe,
} from "../dominio/contratos";
import {
  ETIQUETA_SITUACION_EXCEPCION,
  TONO_SITUACION_EXCEPCION,
  situacionExcepcion,
} from "../dominio/cotizacion";
import { DialogoExcepcion } from "../dialogo-excepcion";
import {
  CargandoDetalle,
  Dato,
  DetalleVacio,
  ErrorDeDatos,
  SinDato,
  VolverA,
} from "../piezas";
import { PanelCandados } from "../cotizaciones/panel-candados";
import { ContratoImprimible } from "./contrato-imprimible";
import { DialogoEditarRenovacion, DialogoRenovar } from "./dialogo-renovar";

type Dialogo =
  | "firmar"
  | "cancelar"
  | "renovar"
  | "editar"
  | "descartar"
  | "enviar"
  | "excepcion"
  | null;

/**
 * Detalle de un contrato de renta (decisiones 11 a 13): términos, regla
 * pactada, su origen, las acciones según estado y permisos y el machote
 * completo en la hoja imprimible; lo demás no sale al imprimir.
 */
export function DetalleContrato({ folio }: { folio: string }) {
  const puedeGenerar = usePermiso("inmuebles.contratos.generar");
  const puedeFirmar = usePermiso("inmuebles.contratos.firmar");
  const puedeSolicitar = usePermiso("inmuebles.excepciones.solicitar");
  const contratos = useLista(repoContratos);
  const locales = useLista(repoLocales);
  const plazas = useLista(repoPlazas);
  const clientes = useLista(repoClientes);
  const cotizaciones = useLista(repoCotizaciones);
  const autorizaciones = useLista(repoAutorizaciones);
  const sucursales = useLista(repoSucursales);
  const empresas = useLista(repoEmpresas);
  const [dialogo, setDialogo] = useState<Dialogo>(null);

  const firmar = useMutacion({
    ejecutar: (id: string) => registrarFirma(id),
    exito: (c) => `${c.folio} firmado: el contrato está vigente y el local ocupado.`,
  });
  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarContratoEnFirma(id),
    exito: (c) => `${c.folio} cancelado.`,
  });
  const descartar = useMutacion({
    ejecutar: (id: string) => descartarRenovacion(id),
    exito: (c) => `Se descartó la renovación ${c.folio}.`,
  });
  const enviar = useMutacion({
    ejecutar: (id: string) => enviarRenovacionAFirma(id),
    exito: (c) => `La renovación ${c.folio} está en firma.`,
  });

  const listas = [
    contratos,
    locales,
    plazas,
    clientes,
    cotizaciones,
    autorizaciones,
    sucursales,
    empresas,
  ];
  const error = listas.find((l) => l.error)?.error ?? null;
  if (error) return <ErrorDeDatos error={error} />;
  if (listas.some((l) => l.cargando)) return <CargandoDetalle />;

  const contrato = contratos.datos.find((c) => c.folio === folio);
  const local = locales.datos.find((l) => l.id === contrato?.localId);
  const plaza = plazas.datos.find((p) => p.id === local?.plazaId);
  if (!contrato || !local || !plaza) {
    return (
      <DetalleVacio
        icono={FileSearch}
        titulo="No encontramos este contrato"
        descripcion="Puede que no exista o que sea de otra sucursal. Revisa la sucursal elegida en la barra superior."
        volver={{ href: "/inmuebles/contratos", texto: "Volver a contratos" }}
      />
    );
  }

  const hoy = hoyReal();
  const delLocal = contratos.datos.filter((c) => c.localId === local.id);
  const estado = estadoVisibleContrato(contrato, delLocal, hoy);
  const cliente = clientes.datos.find((c) => c.id === contrato.clienteId);
  const sucursal = sucursales.datos.find((s) => s.id === contrato.sucursalId);
  const empresa = empresas.datos.find((e) => e.id === sucursal?.empresaId);
  const cotizacion = cotizaciones.datos.find((c) => c.id === contrato.cotizacionId);
  const anterior = contratos.datos.find((c) => c.id === contrato.contratoAnteriorId);
  const renovacion = renovacionDe(contrato, delLocal, [
    "BORRADOR",
    "EN_FIRMA",
    "VIGENTE",
  ]);
  const esBorradorDeRenovacion =
    contrato.estado === "BORRADOR" && contrato.contratoAnteriorId !== undefined;
  const candados = esBorradorDeRenovacion
    ? evaluarCandadosRenovacion(contrato, local, autorizaciones.datos)
    : [];
  const precio = candados.at(0);
  const excepcion = autorizacionVigente(
    TIPO_EXCEPCION,
    contrato.id,
    autorizaciones.datos,
  );
  const situacion = excepcion ? situacionExcepcion(excepcion) : undefined;
  const excepcionAbierta = situacion === "POR_AUTORIZAR" || situacion === "POR_APLICAR";

  return (
    <div className="flex flex-col gap-6">
      <div data-no-imprimir className="flex flex-col gap-6">
        <PageHeader
          titulo={`Contrato ${contrato.folio}`}
          descripcion={
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>{cliente?.nombre ?? "Cliente no encontrado"}</span>
              <StatusChip
                tono={TONO_ESTADO_CONTRATO[estado]}
                etiqueta={ETIQUETA_ESTADO_CONTRATO[estado]}
              />
            </span>
          }
          acciones={
            <>
              <VolverA href="/inmuebles/contratos" texto="Contratos" />
              <BotonImprimir />
              {contrato.estado === "EN_FIRMA" && puedeFirmar ? (
                <>
                  <Button variant="destructive" onClick={() => setDialogo("cancelar")}>
                    <Ban aria-hidden />
                    Cancelar
                  </Button>
                  <Button onClick={() => setDialogo("firmar")}>
                    <PenLine aria-hidden />
                    Registrar firma
                  </Button>
                </>
              ) : null}
              {puedeGenerar && renovable(contrato, delLocal, hoy) ? (
                <Button onClick={() => setDialogo("renovar")}>
                  <RefreshCw aria-hidden />
                  Renovar
                </Button>
              ) : null}
              {esBorradorDeRenovacion && puedeGenerar ? (
                <>
                  <Button variant="destructive" onClick={() => setDialogo("descartar")}>
                    <Trash2 aria-hidden />
                    Descartar
                  </Button>
                  <Button variant="outline" onClick={() => setDialogo("editar")}>
                    <Pencil aria-hidden />
                    Editar
                  </Button>
                  <Button
                    disabled={precio?.estado === "FALLA"}
                    title={precio?.estado === "FALLA" ? precio.detalle : undefined}
                    onClick={() => setDialogo("enviar")}
                  >
                    <Send aria-hidden />
                    Enviar a firma
                  </Button>
                </>
              ) : null}
              {esBorradorDeRenovacion &&
              puedeSolicitar &&
              precio?.estado === "FALLA" &&
              !excepcionAbierta ? (
                <Button variant="outline" onClick={() => setDialogo("excepcion")}>
                  <ShieldAlert aria-hidden />
                  Solicitar excepción
                </Button>
              ) : null}
            </>
          }
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <SectionCard titulo="Términos">
            <dl>
              <Dato etiqueta="Local">
                <Link
                  href={`/inmuebles/plazas/${plaza.id}?local=${local.id}`}
                  className={buttonVariants({ variant: "link" })}
                >
                  {local.codigo} · {plaza.nombre}
                </Link>
              </Dato>
              <Dato etiqueta="Renta mensual">
                <MoneyAmount valor={contrato.rentaMensual} />
              </Dato>
              <Dato etiqueta="Vigencia">
                {formatFecha(contrato.inicio)} a {formatFecha(contrato.fin)} ·{" "}
                {formatNumero(mesesDeContrato(contrato))} meses
              </Dato>
              <Dato etiqueta="Depósito">
                {formatNumero(contrato.depositoMeses)} meses ·{" "}
                <MoneyAmount valor={contrato.rentaMensual * contrato.depositoMeses} />
              </Dato>
              <Dato etiqueta="Gracia">{formatNumero(contrato.mesesGracia)} meses</Dato>
              <Dato etiqueta="Regla pactada">
                {describirRegla(contrato.reglaPactada)}
              </Dato>
            </dl>
          </SectionCard>
          <SectionCard titulo="Origen">
            <dl>
              <Dato etiqueta="Cotización">
                {cotizacion ? (
                  <Link
                    href={`/inmuebles/cotizaciones/${cotizacion.folio}`}
                    className={buttonVariants({ variant: "link" })}
                  >
                    {cotizacion.folio}
                  </Link>
                ) : (
                  <SinDato texto="No nació de una cotización" />
                )}
              </Dato>
              <Dato etiqueta="Renueva a">
                {anterior ? (
                  <Link
                    href={`/inmuebles/contratos/${anterior.folio}`}
                    className={buttonVariants({ variant: "link" })}
                  >
                    {anterior.folio}
                  </Link>
                ) : (
                  <SinDato texto="Contrato original" />
                )}
              </Dato>
              <Dato etiqueta="Su renovación">
                {renovacion ? (
                  <Link
                    href={`/inmuebles/contratos/${renovacion.folio}`}
                    className={buttonVariants({ variant: "link" })}
                  >
                    {renovacion.folio}
                  </Link>
                ) : (
                  <SinDato texto="Sin renovación" />
                )}
              </Dato>
              {excepcion && situacion ? (
                <Dato etiqueta="Excepción de precio">
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <StatusChip
                      tono={TONO_SITUACION_EXCEPCION[situacion]}
                      etiqueta={ETIQUETA_SITUACION_EXCEPCION[situacion]}
                    />
                    <Link
                      href={`/bandeja/autorizaciones?id=${excepcion.id}`}
                      className={buttonVariants({ variant: "link" })}
                    >
                      Ver {excepcion.folio}
                    </Link>
                  </span>
                </Dato>
              ) : null}
            </dl>
          </SectionCard>
        </div>
        {esBorradorDeRenovacion ? <PanelCandados candados={candados} /> : null}
      </div>

      <ContratoImprimible
        contrato={contrato}
        local={local}
        plaza={plaza}
        arrendatario={cliente ? { nombre: cliente.nombre, rfc: cliente.rfc } : undefined}
        arrendador={
          empresa ? { razonSocial: empresa.razonSocial, rfc: empresa.rfc } : undefined
        }
      />

      <DialogoConfirmar
        abierto={dialogo === "firmar"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "firmar" : null)}
        titulo={`Registrar la firma de ${contrato.folio}`}
        descripcion={`El contrato queda vigente y el local ${local.codigo} ocupado por ${cliente?.nombre ?? "su cliente"}.`}
        textoConfirmar="Registrar firma"
        onConfirmar={async () => {
          const resultado = await firmar.ejecutar(contrato.id);
          if (resultado.ok) {
            setDialogo(null);
          }
        }}
      />
      <DialogoConfirmar
        abierto={dialogo === "cancelar"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "cancelar" : null)}
        titulo={`Cancelar ${contrato.folio}`}
        descripcion="El contrato y su cotización quedan cancelados; si el local sigue en cotización, vuelve a disponible."
        textoConfirmar="Cancelar contrato"
        destructivo
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(contrato.id);
          if (resultado.ok) {
            setDialogo(null);
          }
        }}
      />
      <DialogoConfirmar
        abierto={dialogo === "descartar"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "descartar" : null)}
        titulo={`Descartar la renovación ${contrato.folio}`}
        descripcion="Queda cancelada; el contrato anterior vuelve a mostrarse por vencer si le toca."
        textoConfirmar="Descartar"
        destructivo
        onConfirmar={async () => {
          const resultado = await descartar.ejecutar(contrato.id);
          if (resultado.ok) {
            setDialogo(null);
          }
        }}
      />
      <DialogoConfirmar
        abierto={dialogo === "enviar"}
        onAbiertoChange={(abierto) => setDialogo(abierto ? "enviar" : null)}
        titulo={`Enviar a firma ${contrato.folio}`}
        descripcion={`La renovación queda en firma por ${formatMoneda(contrato.rentaMensual)} al mes.`}
        textoConfirmar="Enviar a firma"
        onConfirmar={async () => {
          const resultado = await enviar.ejecutar(contrato.id);
          if (resultado.ok) {
            setDialogo(null);
          }
        }}
      />
      {renovable(contrato, delLocal, hoy) ? (
        <DialogoRenovar
          contrato={contrato}
          abierto={dialogo === "renovar"}
          onAbiertoChange={(abierto) => setDialogo(abierto ? "renovar" : null)}
        />
      ) : null}
      {esBorradorDeRenovacion ? (
        <>
          <DialogoEditarRenovacion
            renovacion={contrato}
            abierto={dialogo === "editar"}
            onAbiertoChange={(abierto) => setDialogo(abierto ? "editar" : null)}
          />
          <DialogoExcepcion
            descripcion={`La renta de ${formatMoneda(contrato.rentaMensual)} queda ${formatMoneda(local.precioMinimo - contrato.rentaMensual)} bajo el mínimo del local ${local.codigo}.`}
            abierto={dialogo === "excepcion"}
            onAbiertoChange={(abierto) => setDialogo(abierto ? "excepcion" : null)}
            solicitar={(motivo) => solicitarExcepcionDeRenovacion(contrato.id, motivo)}
          />
        </>
      ) : null}
    </div>
  );
}
