"use client";

import { useState } from "react";
import { Ban, Banknote, Pencil } from "lucide-react";

import {
  DialogoConfirmar,
  PanelDetalle,
  StatusChip,
  Timeline,
  type EventoTimeline,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { ETIQUETA_CLASIFICACION, type Categoria } from "@/modulos/catalogos";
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
  TONO_ESTADO_CUENTA,
  estadoDeCuenta,
  seCancelaDesdeFinanzas,
} from "../dominio/cuentas";
import type { CuentaBancaria, CuentaPorPagar, Pago } from "../dominio/tipos";
import { cancelarCuenta } from "../datos/servicios";
import { pagosDeCuenta } from "./agregados";
import { DialogoCuentaPorPagar } from "./dialogo-cuenta";
import { DialogoPagoProveedor } from "./dialogo-pago";

/**
 * Inspector de una cuenta por pagar: importes, datos, origen, pagos (con
 * anular) e historial, y las acciones según permisos y estado.
 */
export function PanelCuentaPorPagar({
  abierto,
  onCerrar,
  cuenta,
  cuentas,
  proveedor,
  proyecto,
  categoria,
  pagos,
  bancos,
  conProyectos,
  hoy,
}: {
  abierto: boolean;
  onCerrar: () => void;
  cuenta: CuentaPorPagar | undefined;
  cuentas: readonly CuentaPorPagar[];
  proveedor: string;
  proyecto: Proyecto | undefined;
  categoria: Categoria | undefined;
  pagos: readonly Pago[];
  bancos: readonly CuentaBancaria[];
  conProyectos: boolean;
  hoy: FechaISO;
}) {
  const puedePagar = usePermiso("finanzas.cuentas-por-pagar.pagar");
  const puedeEditar = usePermiso("finanzas.cuentas-por-pagar.editar");
  const puedeCancelar = usePermiso("finanzas.cuentas-por-pagar.cancelar");
  const [dialogo, setDialogo] = useState<"pago" | "editar" | "cancelar" | null>(null);
  const cancelar = useMutacion({
    ejecutar: (id: string) => cancelarCuenta("PAGAR", id),
    exito: "Cuenta cancelada.",
  });

  if (!cuenta) {
    return null;
  }

  const estado = estadoDeCuenta(cuenta, hoy);
  const vigente = !cuenta.cancelada;
  const propios = pagosDeCuenta(cuenta, pagos);
  const historial: EventoTimeline[] = [
    {
      id: `emision-${cuenta.id}`,
      fecha: cuenta.fechaEmision,
      titulo: "Factura recibida",
      detalle: `Total ${formatMoneda(cuenta.total, cuenta.moneda)}`,
      tono: "morado",
    },
    ...propios.map((pago): EventoTimeline => ({
      id: pago.id,
      fecha: pago.fecha,
      titulo: `Pago de ${formatMoneda(pago.monto, cuenta.moneda)}`,
      detalle: [ETIQUETA_METODO_PAGO[pago.metodo], pago.referencia]
        .filter(Boolean)
        .join(" · "),
      tono: "verde",
    })),
  ];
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
      {puedePagar && vigente && estado !== "PAGADA" ? (
        <Button onClick={() => setDialogo("pago")}>
          <Banknote aria-hidden />
          Registrar pago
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
        subtitulo={`${proveedor} · ${cuenta.descripcion}`}
        estado={
          <StatusChip
            tono={TONO_ESTADO_CUENTA[estado]}
            etiqueta={ETIQUETA_ESTADO_CUENTA[estado]}
          />
        }
        secciones={[
          {
            titulo: "Importes",
            contenido: <ImportesDeCuenta cuenta={cuenta} etiquetaAbonado="Pagado" />,
          },
          {
            titulo: "Datos",
            contenido: (
              <dl>
                <Dato etiqueta="Proveedor">{proveedor}</Dato>
                {conProyectos ? (
                  <Dato etiqueta="Proyecto">
                    {proyecto ? `${proyecto.clave} · ${proyecto.nombre}` : <SinDato />}
                  </Dato>
                ) : null}
                <Dato etiqueta="Categoría">{categoria?.nombre ?? <SinDato />}</Dato>
                <Dato etiqueta="Clasificación">
                  {cuenta.clasificacion ? (
                    ETIQUETA_CLASIFICACION[cuenta.clasificacion]
                  ) : (
                    <SinDato />
                  )}
                </Dato>
                <Dato etiqueta="Emisión">{formatFecha(cuenta.fechaEmision)}</Dato>
                <DatoVencimiento cuenta={cuenta} hoy={hoy} />
                <Dato etiqueta="Moneda">{cuenta.moneda}</Dato>
              </dl>
            ),
          },
          { titulo: "Origen", contenido: <OrigenDeCuenta cuenta={cuenta} /> },
          {
            titulo: "Pagos",
            contenido: (
              <PagosDeCuenta
                cuenta={cuenta}
                pagos={propios}
                bancos={bancos}
                permisoAnular="finanzas.cuentas-por-pagar.pagar"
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

      <DialogoPagoProveedor
        abierto={dialogo === "pago"}
        onAbiertoChange={cerrarDialogo}
        cuenta={cuenta}
        proveedor={proveedor}
      />
      <DialogoCuentaPorPagar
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
            ? "Dejará de contar en lo que debes y no recibirá pagos. Su factura vuelve al Buzón SAT como nueva. Si tiene pagos, primero hay que anularlos."
            : "Dejará de contar en lo que debes y no recibirá pagos. Si tiene pagos, primero hay que anularlos."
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
