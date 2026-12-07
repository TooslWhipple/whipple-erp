"use client";

import { useState } from "react";
import { Ban, HandCoins, MessageSquarePlus, Pencil } from "lucide-react";

import {
  DialogoConfirmar,
  PanelDetalle,
  StatusChip,
  Timeline,
  type EventoTimeline,
  type TonoChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import type { Categoria } from "@/modulos/catalogos";
import type { Proyecto } from "@/modulos/proyectos";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha, formatMoneda } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";
import type { FechaISO } from "@/nucleo/tipos";

import {
  DatoVencimiento,
  ImportesDeCuenta,
  OrigenDeCuenta,
} from "../comun/detalle-cuenta";
import { PagosDeCuenta } from "../comun/pagos-de-cuenta";
import { Dato, SinDato } from "../comun/piezas";
import {
  ETIQUETA_ESTADO_CUENTA,
  ETIQUETA_METODO_PAGO,
  ETIQUETA_RESULTADO_SEGUIMIENTO,
  ETIQUETA_TIPO_SEGUIMIENTO,
  TONO_ESTADO_CUENTA,
  estadoDeCuenta,
  seCancelaDesdeFinanzas,
} from "../dominio/cuentas";
import type {
  CuentaBancaria,
  CuentaPorCobrar,
  Pago,
  ResultadoSeguimiento,
  Seguimiento,
} from "../dominio/tipos";
import { cancelarCuenta } from "../datos/servicios";
import { historialDeCuenta, type EventoCuenta } from "./agregados";
import { DialogoCobro } from "./dialogo-cobro";
import { DialogoCuentaPorCobrar } from "./dialogo-cuenta";
import { DialogoSeguimiento } from "./dialogo-seguimiento";

const TONO_RESULTADO: Record<ResultadoSeguimiento, TonoChip> = {
  CONTACTADO: "azul",
  NO_CONTACTADO: "neutro",
  PROMESA_DE_PAGO: "ambar",
  EN_DISPUTA: "rojo",
  OTRO: "neutro",
};

function eventoDeTimeline(evento: EventoCuenta, cuenta: CuentaPorCobrar): EventoTimeline {
  if (evento.tipo === "COBRO" && evento.pago) {
    const { pago } = evento;
    return {
      id: evento.id,
      fecha: evento.fecha,
      titulo: `Cobro de ${formatMoneda(pago.monto, cuenta.moneda)}`,
      detalle: [ETIQUETA_METODO_PAGO[pago.metodo], pago.referencia]
        .filter(Boolean)
        .join(" · "),
      tono: "verde",
    };
  }
  if (evento.tipo === "SEGUIMIENTO" && evento.seguimiento) {
    const { seguimiento } = evento;
    return {
      id: evento.id,
      fecha: evento.fecha,
      titulo: `${ETIQUETA_TIPO_SEGUIMIENTO[seguimiento.tipo]} · ${ETIQUETA_RESULTADO_SEGUIMIENTO[seguimiento.resultado]}`,
      detalle: seguimiento.proximaFecha
        ? `${seguimiento.descripcion} Próximo contacto: ${formatFecha(seguimiento.proximaFecha)}.`
        : seguimiento.descripcion,
      tono: TONO_RESULTADO[seguimiento.resultado],
    };
  }
  return {
    id: evento.id,
    fecha: evento.fecha,
    titulo: "Emisión de la factura",
    detalle: `Total ${formatMoneda(cuenta.total, cuenta.moneda)}`,
    tono: "morado",
  };
}

/**
 * Inspector de una cuenta por cobrar: importes, datos, origen, cobros (con
 * anular) e historial, y las acciones según permisos y estado.
 */
export function PanelCuentaPorCobrar({
  abierto,
  onCerrar,
  cuenta,
  cuentas,
  cliente,
  proyecto,
  categoria,
  pagos,
  seguimientos,
  bancos,
  conProyectos,
  hoy,
}: {
  abierto: boolean;
  onCerrar: () => void;
  cuenta: CuentaPorCobrar | undefined;
  cuentas: readonly CuentaPorCobrar[];
  cliente: string;
  proyecto: Proyecto | undefined;
  categoria: Categoria | undefined;
  pagos: readonly Pago[];
  seguimientos: readonly Seguimiento[];
  bancos: readonly CuentaBancaria[];
  conProyectos: boolean;
  hoy: FechaISO;
}) {
  const puedeCobrar = usePermiso("finanzas.cuentas-por-cobrar.cobrar");
  const puedeEditar = usePermiso("finanzas.cuentas-por-cobrar.editar");
  const puedeCancelar = usePermiso("finanzas.cuentas-por-cobrar.cancelar");
  const [dialogo, setDialogo] = useState<
    "cobro" | "seguimiento" | "editar" | "cancelar" | null
  >(null);
  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarCuenta("COBRAR", id),
    exito: "Cuenta cancelada.",
  });

  if (!cuenta) {
    return null;
  }

  const estado = estadoDeCuenta(cuenta, hoy);
  const vigente = !cuenta.cancelada;
  const pagosDeCuenta = pagos.filter(
    (p) => p.tipo === "COBRO" && p.cuentaId === cuenta.id,
  );
  const historial = historialDeCuenta(cuenta, pagosDeCuenta, seguimientos).map((evento) =>
    eventoDeTimeline(evento, cuenta),
  );
  const cerrarDialogo = (abrir: boolean) => !abrir && setDialogo(null);

  const acciones = (
    <>
      {puedeCancelar && vigente && seCancelaDesdeFinanzas(cuenta.origen) ? (
        <Button variant="destructive" onClick={() => setDialogo("cancelar")}>
          <Ban aria-hidden />
          Cancelar
        </Button>
      ) : null}
      {puedeEditar && vigente ? (
        <Button variant="outline" onClick={() => setDialogo("editar")}>
          <Pencil aria-hidden />
          Editar
        </Button>
      ) : null}
      {puedeCobrar && vigente ? (
        <Button variant="outline" onClick={() => setDialogo("seguimiento")}>
          <MessageSquarePlus aria-hidden />
          Registrar seguimiento
        </Button>
      ) : null}
      {puedeCobrar && vigente && estado !== "PAGADA" ? (
        <Button onClick={() => setDialogo("cobro")}>
          <HandCoins aria-hidden />
          Registrar cobro
        </Button>
      ) : null}
    </>
  );

  return (
    <>
      <PanelDetalle
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={cuenta.folio}
        subtitulo={`${cliente} · ${cuenta.descripcion}`}
        estado={
          <StatusChip
            tono={TONO_ESTADO_CUENTA[estado]}
            etiqueta={ETIQUETA_ESTADO_CUENTA[estado]}
          />
        }
        secciones={[
          {
            titulo: "Importes",
            contenido: <ImportesDeCuenta cuenta={cuenta} etiquetaAbonado="Cobrado" />,
          },
          {
            titulo: "Datos",
            contenido: (
              <dl>
                <Dato etiqueta="Cliente">{cliente}</Dato>
                {conProyectos ? (
                  <Dato etiqueta="Proyecto">
                    {proyecto ? `${proyecto.clave} · ${proyecto.nombre}` : <SinDato />}
                  </Dato>
                ) : null}
                <Dato etiqueta="Categoría">{categoria?.nombre ?? <SinDato />}</Dato>
                <Dato etiqueta="Emisión">{formatFecha(cuenta.fechaEmision)}</Dato>
                <DatoVencimiento cuenta={cuenta} hoy={hoy} />
                <Dato etiqueta="Moneda">{cuenta.moneda}</Dato>
              </dl>
            ),
          },
          { titulo: "Origen", contenido: <OrigenDeCuenta cuenta={cuenta} /> },
          {
            titulo: "Cobros",
            contenido: (
              <PagosDeCuenta
                cuenta={cuenta}
                pagos={pagosDeCuenta}
                bancos={bancos}
                permisoAnular="finanzas.cuentas-por-cobrar.cobrar"
              />
            ),
          },
          { titulo: "Historial", contenido: <Timeline eventos={historial} /> },
          ...(cuenta.notas
            ? [
                {
                  titulo: "Notas",
                  contenido: <p className="whitespace-pre-line">{cuenta.notas}</p>,
                },
              ]
            : []),
        ]}
        acciones={acciones}
      />

      <DialogoCobro
        abierto={dialogo === "cobro"}
        onAbiertoChange={cerrarDialogo}
        cuenta={cuenta}
        cliente={cliente}
      />
      <DialogoSeguimiento
        abierto={dialogo === "seguimiento"}
        onAbiertoChange={cerrarDialogo}
        cuenta={cuenta}
        cliente={cliente}
      />
      <DialogoCuentaPorCobrar
        abierto={dialogo === "editar"}
        onAbiertoChange={cerrarDialogo}
        cuenta={cuenta}
        cuentas={cuentas}
      />
      <DialogoConfirmar
        abierto={dialogo === "cancelar"}
        onAbiertoChange={cerrarDialogo}
        destructivo
        titulo={`¿Cancelar la cuenta ${cuenta.folio}?`}
        descripcion={
          cuenta.origen === "BUZON_SAT"
            ? "Dejará de contar en la cartera y no recibirá cobros. Su factura vuelve al Buzón SAT como nueva. Si tiene cobros, primero hay que anularlos."
            : "Dejará de contar en la cartera y no recibirá cobros ni seguimientos. Si tiene cobros, primero hay que anularlos."
        }
        textoConfirmar="Cancelar cuenta"
        onConfirmar={async () => {
          const resultado = await cancelar.ejecutar(cuenta.id);
          if (resultado.ok) {
            setDialogo(null);
          }
        }}
      />
    </>
  );
}
