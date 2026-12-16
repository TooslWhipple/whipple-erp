"use client";

import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Play } from "lucide-react";

import {
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  SegmentedControl,
  SoloConPermiso,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatNumero } from "@/nucleo/formato";
import { repoMensajes } from "@/nucleo/mensajeria";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { VistaAntiguedad } from "../comun/vista-antiguedad";
import {
  ETIQUETA_ETAPA_GESTION,
  ETAPAS_DE_GESTION,
  tableroDeCartera,
} from "../dominio/cobranza";
import { repoCuentasPorCobrar, repoPagos, repoSeguimientos } from "../datos/repositorios";
import {
  repoEnviosCobranza,
  repoReglasCobranza,
} from "../datos/repositorios-cobranza-automatica";
import {
  ejecutarCobranza,
  textoDeResumenCobranza,
} from "../datos/servicios-cobranza-automatica";
import {
  agruparPorEtapa,
  agruparPorRango,
  conteoPorEtapa,
  filasDeHistorial,
  type AgrupacionTablero,
  type VistaCobranza,
} from "./agregados";
import { HistorialDeEnvios } from "./historial-de-envios";
import { ListaDeReglas } from "./lista-de-reglas";
import { TableroDeCartera } from "./tablero-de-cartera";

const VISTAS: readonly { valor: VistaCobranza; etiqueta: string }[] = [
  { valor: "TABLERO", etiqueta: "Tablero" },
  { valor: "REGLAS", etiqueta: "Reglas" },
  { valor: "HISTORIAL", etiqueta: "Historial" },
];

const AGRUPACIONES: readonly { valor: AgrupacionTablero; etiqueta: string }[] = [
  { valor: "ANTIGUEDAD", etiqueta: "Por antigüedad" },
  { valor: "ETAPA", etiqueta: "Por etapa" },
];

/**
 * Cobranza automática (capturas p09-2 y p22-3): el tablero de cartera por
 * antigüedad o por etapa, las reglas de recordatorio y el historial de
 * envíos. «Ejecutar ahora» corre la cobranza en la sucursal activa. El
 * kanban por etapa es diseño propio, por validar con Allan.
 */
export function PantallaCobranzaAutomatica() {
  const cuentas = useLista(repoCuentasPorCobrar);
  const pagos = useLista(repoPagos);
  const seguimientos = useLista(repoSeguimientos);
  const reglas = useLista(repoReglasCobranza);
  const envios = useLista(repoEnviosCobranza);
  const clientes = useLista(repoClientes);
  const mensajes = useLista(repoMensajes);
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const sinSucursal = sucursalActivaId === null;
  const fechaHoy = hoy();

  const [vista, setVista] = useState<VistaCobranza>("TABLERO");
  const [agrupacion, setAgrupacion] = useState<AgrupacionTablero>("ANTIGUEDAD");

  const consultas = [cuentas, pagos, seguimientos, reglas, envios, clientes, mensajes];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombres = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const tarjetas = useMemo(
    () =>
      tableroDeCartera(
        cuentas.datos,
        seguimientos.datos,
        envios.datos,
        pagos.datos,
        nombres,
        fechaHoy,
      ),
    [cuentas.datos, seguimientos.datos, envios.datos, pagos.datos, nombres, fechaHoy],
  );
  const nombreDe = useCallback((id: string) => nombres.get(id) ?? id, [nombres]);
  const conteo = conteoPorEtapa(tarjetas);
  const historial = useMemo(
    () => filasDeHistorial(envios.datos, reglas.datos, cuentas.datos, nombres),
    [envios.datos, reglas.datos, cuentas.datos, nombres],
  );
  const porMensaje = useMemo(
    () => new Map(mensajes.datos.map((mensaje) => [mensaje.id, mensaje])),
    [mensajes.datos],
  );

  const ejecutar = useMutacion({
    ejecutar: () => ejecutarCobranza(),
    exito: (resultado) => `${textoDeResumenCobranza(resultado)}.`,
  });

  return (
    <>
      <PageHeader
        titulo="Cobranza automática"
        descripcion="Recordatorios por reglas a una cuenta por cliente, sin repetir avisos, y el tablero de cartera por antigüedad o por etapa de gestión. El kanban por etapa es diseño propio, por validar con Allan."
        acciones={
          <SoloConPermiso permiso="finanzas.cobranza-automatica.ejecutar">
            <Button
              disabled={cargando || sinSucursal || ejecutar.pendiente}
              title={sinSucursal ? "Elige una sucursal" : undefined}
              onClick={() => void ejecutar.ejecutar(undefined)}
            >
              <Play aria-hidden />
              {ejecutar.pendiente ? "Ejecutando…" : "Ejecutar ahora"}
            </Button>
          </SoloConPermiso>
        }
      />
      <div className="flex flex-wrap items-center gap-3 text-sm text-texto-secundario">
        <Badge variant="outline">Conexión de demostración</Badge>
        <span>WhatsApp y correo son simulados: nada sale de la aplicación.</span>
      </div>
      {sinSucursal ? (
        <p role="alert" className="text-sm text-atencion">
          Elige una sucursal: la cobranza automática corre en la sucursal activa.
        </p>
      ) : null}

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <SegmentedControl<VistaCobranza>
            etiqueta="Vista de la cobranza"
            opciones={VISTAS}
            valor={vista}
            onChange={setVista}
          />

          {vista === "TABLERO" ? (
            <>
              <KpiRow>
                {ETAPAS_DE_GESTION.map((etapa) => (
                  <KpiCard
                    key={etapa}
                    etiqueta={ETIQUETA_ETAPA_GESTION[etapa]}
                    valor={formatNumero(conteo[etapa])}
                    tono={
                      etapa === "VENCIDA_SIN_GESTION" && conteo[etapa] > 0
                        ? "peligro"
                        : etapa === "PAGADA" && conteo[etapa] > 0
                          ? "positivo"
                          : "neutro"
                    }
                    cargando={cargando}
                  />
                ))}
              </KpiRow>
              <SegmentedControl<AgrupacionTablero>
                etiqueta="Agrupar el tablero"
                opciones={AGRUPACIONES}
                valor={agrupacion}
                onChange={setAgrupacion}
              />
              <TableroDeCartera
                etiqueta={
                  agrupacion === "ANTIGUEDAD"
                    ? "Cartera por antigüedad"
                    : "Cartera por etapa de gestión"
                }
                columnas={
                  agrupacion === "ANTIGUEDAD"
                    ? agruparPorRango(tarjetas)
                    : agruparPorEtapa(tarjetas)
                }
              />
              {agrupacion === "ANTIGUEDAD" ? (
                <VistaAntiguedad
                  cuentas={cuentas.datos}
                  hoy={fechaHoy}
                  nombreDe={nombreDe}
                  etiquetaTercero="Cliente"
                  cargando={cargando}
                />
              ) : null}
            </>
          ) : vista === "REGLAS" ? (
            <ListaDeReglas reglas={reglas.datos} sinSucursal={sinSucursal} />
          ) : (
            <HistorialDeEnvios
              filas={historial}
              mensajes={porMensaje}
              cargando={cargando}
            />
          )}
        </>
      )}
    </>
  );
}
