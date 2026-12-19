"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Ban, Link2 } from "lucide-react";

import { DialogoConfirmar, PanelDetalle, StatusChip } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useMutacion } from "@/nucleo/datos/hooks";
import { formatMomento } from "@/nucleo/formato";
import { useSolucionActiva } from "@/nucleo/modulos/configuracion";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { rutaDeCliente360 } from "../cliente-360/ruta";
import type { Cliente } from "../dominio/tipos";
import type { FilaDeRegistro } from "./agregados";
import {
  ETIQUETA_FUENTE,
  ETIQUETA_SITUACION,
  UMBRAL_DE_CRUCE_FUERTE,
} from "./dominio/coincidencia";
import { marcarComoDistinto, unirRegistro } from "./datos/servicios";

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 py-0.5">
      <dt className="text-texto-secundario">{etiqueta}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/**
 * Un registro de una fuente junto a cada cliente candidato, con su puntaje y
 * sus motivos. Con `catalogos.identidad.resolver` se decide si es el mismo
 * (solo vincula) o no (deja la cola para siempre).
 */
export function PanelCruce({
  fila,
  clientes,
  nombreUsuario,
  onCerrar,
}: {
  fila: FilaDeRegistro | undefined;
  clientes: readonly Cliente[];
  nombreUsuario: (id: string) => string;
  onCerrar: () => void;
}) {
  const puedeResolver = usePermiso("catalogos.identidad.resolver");
  const conCliente360 = useSolucionActiva("cliente-360");
  const verFicha = usePermiso("catalogos.cliente-360.ver");
  const [uniendo, setUniendo] = useState<Cliente | null>(null);
  const unir = useMutacion({
    ejecutar: (entrada: { registroId: string; clienteId: string }) =>
      unirRegistro(entrada.registroId, entrada.clienteId),
    exito: "Registro vinculado con el cliente.",
  });
  const distinto = useMutacion({
    ejecutar: (registroId: string) => marcarComoDistinto(registroId),
    exito: "Registro marcado como distinto: ya no se propondrá.",
  });

  if (!fila) {
    return null;
  }
  const { registro, situacion } = fila;
  const porId = new Map(clientes.map((c) => [c.id, c]));
  const nombreDeCliente = (cliente: Cliente) =>
    conCliente360 && verFicha ? (
      <Link href={rutaDeCliente360(cliente.id)} className="text-marca hover:underline">
        {cliente.nombre}
      </Link>
    ) : (
      cliente.nombre
    );

  const candidatos =
    situacion.tipo === "POR_REVISAR"
      ? situacion.candidatos.flatMap((candidato) => {
          const cliente = porId.get(candidato.clienteId);
          return cliente ? [{ ...candidato, cliente }] : [];
        })
      : [];
  const vinculado =
    situacion.tipo === "VINCULADO" ? porId.get(situacion.clienteId) : undefined;

  return (
    <PanelDetalle
      abierto
      onCerrar={onCerrar}
      titulo={registro.nombre}
      subtitulo={`${ETIQUETA_FUENTE[registro.fuente]} · simulada`}
      estado={
        <StatusChip
          tono={
            situacion.tipo === "POR_REVISAR"
              ? "ambar"
              : situacion.tipo === "VINCULADO"
                ? "verde"
                : "neutro"
          }
          etiqueta={ETIQUETA_SITUACION[situacion.tipo]}
        />
      }
      secciones={[
        {
          titulo: "Registro de la fuente",
          contenido: (
            <dl>
              <Dato etiqueta="Nombre">{registro.nombre}</Dato>
              <Dato etiqueta="RFC">
                <span className="font-mono">{registro.rfc ?? "Sin RFC"}</span>
              </Dato>
              <Dato etiqueta="Teléfono">{registro.telefono ?? "Sin teléfono"}</Dato>
              <Dato etiqueta="Correo">{registro.correo ?? "Sin correo"}</Dato>
            </dl>
          ),
        },
        ...(candidatos.length > 0
          ? [
              {
                titulo: "Clientes candidatos",
                contenido: (
                  <ul className="space-y-3">
                    {candidatos.map(({ cliente, puntaje, motivos }) => (
                      <li
                        key={cliente.id}
                        className="space-y-2 rounded-lg border border-borde p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusChip
                            tono={puntaje >= UMBRAL_DE_CRUCE_FUERTE ? "rojo" : "ambar"}
                            etiqueta={`${puntaje} puntos`}
                          />
                          <span className="font-medium">{nombreDeCliente(cliente)}</span>
                        </div>
                        <dl>
                          <Dato etiqueta="RFC">
                            <span className="font-mono">{cliente.rfc}</span>
                          </Dato>
                          <Dato etiqueta="Teléfono">
                            {cliente.telefono ?? "Sin teléfono"}
                          </Dato>
                          <Dato etiqueta="Por qué">{motivos.join(", ")}</Dato>
                        </dl>
                        {puedeResolver ? (
                          <Button size="sm" onClick={() => setUniendo(cliente)}>
                            <Link2 aria-hidden />
                            Es el mismo
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ),
              },
            ]
          : []),
        ...(vinculado
          ? [
              {
                titulo: "Vinculado con",
                contenido: (
                  <dl>
                    <Dato etiqueta="Cliente">{nombreDeCliente(vinculado)}</Dato>
                    <Dato etiqueta="Motivo">
                      {situacion.tipo === "VINCULADO" && situacion.por === "RFC"
                        ? "RFC igual: se vinculó solo"
                        : "Lo decidió una persona"}
                    </Dato>
                  </dl>
                ),
              },
            ]
          : []),
        ...(registro.decision
          ? [
              {
                titulo: "Decisión",
                contenido: `${
                  registro.decision.tipo === "UNIDO" ? "Es el mismo" : "No es el mismo"
                } · ${nombreUsuario(registro.decision.decididoPor)} · ${formatMomento(
                  registro.decision.decididoEn,
                )}`,
              },
            ]
          : []),
      ]}
      acciones={
        situacion.tipo === "POR_REVISAR" && puedeResolver ? (
          <>
            <Button
              variant="outline"
              disabled={distinto.pendiente}
              onClick={async () => {
                const resultado = await distinto.ejecutar(registro.id);
                if (resultado.ok) onCerrar();
              }}
            >
              <Ban aria-hidden />
              No es el mismo
            </Button>
            <DialogoConfirmar
              abierto={uniendo !== null}
              onAbiertoChange={(abrir) => !abrir && setUniendo(null)}
              titulo={`¿«${registro.nombre}» es ${uniendo?.nombre ?? "el cliente"}?`}
              descripcion="Solo se vincula el registro con el cliente: no se cambia ni se borra ningún cliente."
              textoConfirmar="Sí, es el mismo"
              onConfirmar={async () => {
                if (!uniendo) return;
                const resultado = await unir.ejecutar({
                  registroId: registro.id,
                  clienteId: uniendo.id,
                });
                if (resultado.ok) {
                  setUniendo(null);
                  onCerrar();
                }
              }}
            />
          </>
        ) : undefined
      }
    />
  );
}
