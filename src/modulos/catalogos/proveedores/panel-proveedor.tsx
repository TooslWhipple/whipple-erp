"use client";

import { useState } from "react";
import { Pencil, Power, PowerOff } from "lucide-react";

import { DialogoConfirmar, PanelDetalle, StatusChip } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatFecha } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { Dato, SinDato } from "../clientes/panel-cliente";
import { repoProveedores } from "../datos/repositorios";
import { ETIQUETA_PARTIDA } from "../dominio/reglas";
import type { Proveedor } from "../dominio/tipos";
import { DialogoProveedor } from "./dialogo-proveedor";

/** Inspector de un proveedor: sus datos y partidas, y editar, desactivar o reactivar. */
export function PanelProveedor({
  abierto,
  onCerrar,
  proveedor,
  proveedores,
}: {
  abierto: boolean;
  onCerrar: () => void;
  proveedor: Proveedor | undefined;
  proveedores: readonly Proveedor[];
}) {
  const puedeEditar = usePermiso("catalogos.proveedores.editar");
  const puedeActivar = usePermiso("catalogos.proveedores.eliminar");
  const [editando, setEditando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const cambiarEstado = useMutacion({
    ejecutar: (objetivo: Proveedor) =>
      repoProveedores.actualizar(objetivo.id, { activo: !objetivo.activo }),
    exito: (salida) =>
      salida.activo ? "Proveedor reactivado." : "Proveedor desactivado.",
  });

  if (!proveedor) {
    return null;
  }

  const acciones =
    puedeEditar || puedeActivar ? (
      <>
        {puedeActivar ? (
          <Button
            variant={proveedor.activo ? "destructive" : "outline"}
            onClick={() => setConfirmando(true)}
          >
            {proveedor.activo ? <PowerOff aria-hidden /> : <Power aria-hidden />}
            {proveedor.activo ? "Desactivar" : "Reactivar"}
          </Button>
        ) : null}
        {puedeEditar ? (
          <Button onClick={() => setEditando(true)}>
            <Pencil aria-hidden />
            Editar proveedor
          </Button>
        ) : null}
        <DialogoProveedor
          abierto={editando}
          onAbiertoChange={setEditando}
          proveedor={proveedor}
          proveedores={proveedores}
        />
        <DialogoConfirmar
          abierto={confirmando}
          onAbiertoChange={setConfirmando}
          destructivo={proveedor.activo}
          titulo={
            proveedor.activo
              ? `¿Desactivar a ${proveedor.nombre}?`
              : `¿Reactivar a ${proveedor.nombre}?`
          }
          descripcion={
            proveedor.activo
              ? "Dejará de aparecer al elegir proveedor en compras, finanzas y licitaciones. Su historial se conserva y puedes reactivarlo después."
              : "Volverá a aparecer al elegir proveedor en compras, finanzas y licitaciones."
          }
          textoConfirmar={
            proveedor.activo ? "Desactivar proveedor" : "Reactivar proveedor"
          }
          onConfirmar={async () => {
            const resultado = await cambiarEstado.ejecutar(proveedor);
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
      titulo={proveedor.nombre}
      subtitulo={
        <span>
          <span className="font-mono">{proveedor.rfc}</span>
          {proveedor.esContratista ? " · Contratista de obra" : null}
        </span>
      }
      estado={
        <StatusChip
          tono={proveedor.activo ? "verde" : "neutro"}
          etiqueta={proveedor.activo ? "Activo" : "Inactivo"}
        />
      }
      secciones={[
        ...(proveedor.esContratista
          ? [
              {
                titulo: "Partidas de obra que atiende",
                contenido: (
                  <ul className="flex flex-wrap gap-1.5">
                    {proveedor.partidasObra.map((partida) => (
                      <li key={partida}>
                        <Badge variant="outline">{ETIQUETA_PARTIDA[partida]}</Badge>
                      </li>
                    ))}
                  </ul>
                ),
              },
            ]
          : []),
        {
          titulo: "Contacto",
          contenido: (
            <dl>
              <Dato etiqueta="Nombre">{proveedor.contacto ?? <SinDato />}</Dato>
              <Dato etiqueta="Correo">{proveedor.correo ?? <SinDato />}</Dato>
              <Dato etiqueta="Teléfono">
                {proveedor.telefono ? (
                  <span className="tabular-nums">{proveedor.telefono}</span>
                ) : (
                  <SinDato />
                )}
              </Dato>
            </dl>
          ),
        },
        {
          titulo: "Condiciones de pago",
          contenido: (
            <dl>
              <Dato etiqueta="Días de crédito">
                {proveedor.diasCredito === 0
                  ? "De contado"
                  : `${proveedor.diasCredito} días`}
              </Dato>
              <Dato etiqueta="Banco">{proveedor.banco ?? <SinDato />}</Dato>
              <Dato etiqueta="Cuenta CLABE">
                {proveedor.cuentaBancaria ? (
                  <span className="font-mono">{proveedor.cuentaBancaria}</span>
                ) : (
                  <SinDato />
                )}
              </Dato>
              <Dato etiqueta="Proveedor desde">
                {formatFecha(proveedor.creadoEn.slice(0, 10))}
              </Dato>
            </dl>
          ),
        },
        ...(proveedor.notas
          ? [
              {
                titulo: "Notas",
                contenido: <p className="whitespace-pre-line">{proveedor.notas}</p>,
              },
            ]
          : []),
      ]}
      acciones={acciones}
    />
  );
}
