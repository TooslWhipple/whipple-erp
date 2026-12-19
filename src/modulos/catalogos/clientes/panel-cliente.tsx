"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CircleUserRound, Pencil, Power, PowerOff } from "lucide-react";

import { DialogoConfirmar, PanelDetalle, StatusChip } from "@/components/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import type { Usuario } from "@/nucleo/sesion/tipos";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { rutaDeCliente360 } from "../cliente-360/ruta";
import { repoClientes } from "../datos/repositorios";
import { ETIQUETA_TIPO_PERSONA } from "../dominio/reglas";
import type { Cliente } from "../dominio/tipos";
import { DialogoCliente } from "./dialogo-cliente";

/** Renglón de un inspector: etiqueta a la izquierda y el dato a la derecha. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 py-1">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-texto">{children}</dd>
    </div>
  );
}

/** Dato opcional que no se capturó. */
export function SinDato() {
  return <span className="text-texto-terciario">Sin capturar</span>;
}

/** Inspector de un cliente: sus datos, y editar, desactivar o reactivar. */
export function PanelCliente({
  abierto,
  onCerrar,
  cliente,
  clientes,
  vendedores,
  nombreVendedor,
}: {
  abierto: boolean;
  onCerrar: () => void;
  cliente: Cliente | undefined;
  clientes: readonly Cliente[];
  vendedores: readonly Usuario[];
  nombreVendedor: string | undefined;
}) {
  const puedeEditar = usePermiso("catalogos.clientes.editar");
  const puedeActivar = usePermiso("catalogos.clientes.eliminar");
  const conCliente360 = useSolucionActiva("cliente-360");
  const puedeVerFicha = usePermiso("catalogos.cliente-360.ver");
  const verFicha = conCliente360 && puedeVerFicha;
  const [editando, setEditando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const cambiarEstado = useMutacion({
    ejecutar: (objetivo: Cliente) =>
      repoClientes.actualizar(objetivo.id, { activo: !objetivo.activo }),
    exito: (salida) => (salida.activo ? "Cliente reactivado." : "Cliente desactivado."),
  });

  if (!cliente) {
    return null;
  }

  const acciones =
    puedeEditar || puedeActivar || verFicha ? (
      <>
        {verFicha ? (
          <Link
            href={rutaDeCliente360(cliente.id)}
            className={buttonVariants({ variant: "outline" })}
          >
            <CircleUserRound aria-hidden />
            Ver ficha 360
          </Link>
        ) : null}
        {puedeActivar ? (
          <Button
            variant={cliente.activo ? "destructive" : "outline"}
            onClick={() => setConfirmando(true)}
          >
            {cliente.activo ? <PowerOff aria-hidden /> : <Power aria-hidden />}
            {cliente.activo ? "Desactivar" : "Reactivar"}
          </Button>
        ) : null}
        {puedeEditar ? (
          <Button onClick={() => setEditando(true)}>
            <Pencil aria-hidden />
            Editar cliente
          </Button>
        ) : null}
        <DialogoCliente
          abierto={editando}
          onAbiertoChange={setEditando}
          cliente={cliente}
          clientes={clientes}
          vendedores={vendedores}
        />
        <DialogoConfirmar
          abierto={confirmando}
          onAbiertoChange={setConfirmando}
          destructivo={cliente.activo}
          titulo={
            cliente.activo
              ? `¿Desactivar a ${cliente.nombre}?`
              : `¿Reactivar a ${cliente.nombre}?`
          }
          descripcion={
            cliente.activo
              ? "Dejará de aparecer al elegir cliente en ventas, finanzas y proyectos. Su historial se conserva y puedes reactivarlo después."
              : "Volverá a aparecer al elegir cliente en ventas, finanzas y proyectos."
          }
          textoConfirmar={cliente.activo ? "Desactivar cliente" : "Reactivar cliente"}
          onConfirmar={async () => {
            const resultado = await cambiarEstado.ejecutar(cliente);
            if (resultado.ok) {
              setConfirmando(false);
            }
          }}
        />
      </>
    ) : undefined;

  return (
    <PanelDetalle
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={cliente.nombre}
      subtitulo={<span className="font-mono">{cliente.rfc}</span>}
      estado={
        <StatusChip
          tono={cliente.activo ? "verde" : "neutro"}
          etiqueta={cliente.activo ? "Activo" : "Inactivo"}
        />
      }
      secciones={[
        {
          titulo: "Datos fiscales",
          contenido: (
            <dl>
              <Dato etiqueta="RFC">
                <span className="font-mono">{cliente.rfc}</span>
              </Dato>
              <Dato etiqueta="Tipo de persona">
                {ETIQUETA_TIPO_PERSONA[cliente.tipoPersona]}
              </Dato>
            </dl>
          ),
        },
        {
          titulo: "Contacto",
          contenido: (
            <dl>
              <Dato etiqueta="Nombre">{cliente.contacto ?? <SinDato />}</Dato>
              <Dato etiqueta="Correo">{cliente.correo ?? <SinDato />}</Dato>
              <Dato etiqueta="Teléfono">
                {cliente.telefono ? (
                  <span className="tabular-nums">{cliente.telefono}</span>
                ) : (
                  <SinDato />
                )}
              </Dato>
            </dl>
          ),
        },
        {
          titulo: "Condiciones comerciales",
          contenido: (
            <dl>
              <Dato etiqueta="Días de crédito">
                {cliente.diasCredito === 0 ? "De contado" : `${cliente.diasCredito} días`}
              </Dato>
              <Dato etiqueta="Vendedor">{nombreVendedor ?? <SinDato />}</Dato>
              <Dato etiqueta="Cliente desde">
                {formatFecha(cliente.creadoEn.slice(0, 10))}
              </Dato>
            </dl>
          ),
        },
        ...(cliente.notas
          ? [
              {
                titulo: "Notas",
                contenido: <p className="whitespace-pre-line">{cliente.notas}</p>,
              },
            ]
          : []),
      ]}
      acciones={acciones}
    />
  );
}
