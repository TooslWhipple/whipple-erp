"use client";

import Link from "next/link";
import { Building } from "lucide-react";

import { EmptyState, KpiCard, StatusChip } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { formatCantidad, formatFecha, formatMoneda } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  MarcoDelPortalCliente,
  SolucionApagada,
  TarjetaDelPortal,
  TituloDeSeccion,
} from "../comun/piezas";
import { usePortalCliente } from "../comun/use-portal-cliente";
import { resumenDeRentas } from "../dominio/rentas";

const ACCESOS = [
  {
    ruta: "/portales/cliente/rentas",
    etiqueta: "Mis rentas",
    permiso: "portales.cliente-rentas.ver",
  },
  {
    ruta: "/portales/cliente/estado-de-cuenta",
    etiqueta: "Estado de cuenta",
    permiso: "portales.cliente-estado-de-cuenta.ver",
  },
  {
    ruta: "/portales/cliente/casos",
    etiqueta: "Mis casos",
    permiso: "portales.cliente-casos.ver",
  },
  {
    ruta: "/portales/cliente/salas",
    etiqueta: "Reservar sala",
    permiso: "portales.cliente-salas.ver",
  },
] as const;

/** Un acceso a otra pantalla del portal, solo con su permiso. */
function Acceso({ ruta, etiqueta, permiso }: (typeof ACCESOS)[number]) {
  const puede = usePermiso(permiso);
  if (!puede) return null;
  return (
    <Link href={ruta} className={buttonVariants({ variant: "outline", size: "sm" })}>
      {etiqueta}
    </Link>
  );
}

/**
 * Inicio del cliente (decisiones 10 y 43): sus locales y oficinas con su
 * renta y vigencia, la renta del mes y lo que falta pagar. Cada sección sale
 * con la solución que la alimenta.
 */
export function InicioDelCliente() {
  const portal = usePortalCliente();
  const { opciones, hoy } = portal;
  return (
    <MarcoDelPortalCliente
      portal={portal}
      titulo="Inicio del cliente"
      descripcion="Tus locales y oficinas, tu renta del mes y tus accesos."
    >
      {(datos) => {
        const resumen = resumenDeRentas(datos.rentas, hoy);
        return (
          <>
            <p className="text-base font-semibold">{`Hola, ${datos.cliente.nombre}`}</p>
            {opciones.rentas ? (
              <div className="grid gap-2">
                <KpiCard etiqueta="Renta del mes" valor={formatMoneda(resumen.delMes)} />
                <KpiCard
                  etiqueta="Por pagar"
                  valor={formatMoneda(resumen.porPagar)}
                  tono={resumen.porPagar > 0 ? "alerta" : "positivo"}
                />
              </div>
            ) : null}
            <TituloDeSeccion>Mis locales y oficinas</TituloDeSeccion>
            {!opciones.locales && !opciones.oficinas ? (
              <SolucionApagada
                soluciones={["erp-de-plazas", "alta-de-espacio"]}
                que="La lista de tus locales y oficinas"
              />
            ) : datos.inmuebles.length === 0 ? (
              <EmptyState
                icono={Building}
                titulo="No tienes locales ni oficinas rentados"
                descripcion="Cuando firmes un contrato, aquí verás su renta y su vigencia."
              />
            ) : (
              <ul className="space-y-2">
                {datos.inmuebles.map((inmueble) => (
                  <li key={inmueble.clave}>
                    <TarjetaDelPortal>
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {inmueble.nombre}
                          </span>
                          <span className="block text-xs text-texto-secundario">
                            {inmueble.lugar}
                          </span>
                        </span>
                        <StatusChip
                          tono={inmueble.tipo === "LOCAL" ? "azul" : "morado"}
                          etiqueta={inmueble.tipo === "LOCAL" ? "Local" : "Oficina"}
                        />
                      </div>
                      <p className="tabular-nums">{`${formatMoneda(inmueble.rentaMensual)} al mes`}</p>
                      <p className="text-xs text-texto-secundario">
                        {`Del ${formatFecha(inmueble.desde)} al ${formatFecha(inmueble.hasta)}`}
                      </p>
                    </TarjetaDelPortal>
                  </li>
                ))}
              </ul>
            )}
            {datos.inmuebles.length > 0 ? (
              <p className="text-xs text-texto-secundario">
                {formatCantidad(
                  datos.inmuebles.length,
                  "inmueble rentado",
                  "inmuebles rentados",
                )}
              </p>
            ) : null}
            <TituloDeSeccion>Accesos</TituloDeSeccion>
            <div className="flex flex-wrap gap-2">
              {ACCESOS.map((acceso) => (
                <Acceso key={acceso.ruta} {...acceso} />
              ))}
            </div>
          </>
        );
      }}
    </MarcoDelPortalCliente>
  );
}
