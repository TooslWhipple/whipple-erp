"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UsersRound } from "lucide-react";

import {
  EmptyState,
  EstadoError,
  ListaDesplegable,
  SectionCard,
  SegmentedControl,
} from "@/components/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { vendedoresDeSucursal } from "@/modulos/ventas";
import { RAIZ_CONSULTAS, useConsulta, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";
import { useConfiguracion } from "@/nucleo/modulos/configuracion";
import { puede } from "@/nucleo/sesion/permisos";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { usePermiso, useSesion } from "@/nucleo/sesion/use-sesion";

import { Conversacion } from "../comun/conversacion";
import { MarcoDelCopiloto } from "../comun/marco";
import { cargarContextoDeVentas } from "../datos/comercial";
import { intencionesVisibles, type PerfilDeCopiloto } from "../dominio/motor";
import {
  INTENCIONES_DE_VENTAS,
  PERMISO_SUPERVISAR,
  responderCliente,
} from "./intenciones";

type PerfilDeVentas = Extract<PerfilDeCopiloto, "VENDEDOR" | "SUPERVISOR">;

const PERFILES: readonly { valor: PerfilDeVentas; etiqueta: string }[] = [
  { valor: "VENDEDOR", etiqueta: "Vendedor" },
  { valor: "SUPERVISOR", etiqueta: "Supervisor" },
];

/** La conversación de un vendedor ya resuelto: su contexto se carga al montarse. */
function ConversacionDeVentas({
  vendedorId,
  perfil,
}: {
  vendedorId: string;
  perfil: PerfilDeVentas;
}) {
  const { rol, sucursalActivaId } = useSesion();
  const { solucionesActivas } = useConfiguracion();
  const contexto = useConsulta(
    [
      "copiloto",
      "comercial",
      hoyReal(),
      sucursalActivaId,
      solucionesActivas,
      vendedorId,
      perfil,
    ],
    () => cargarContextoDeVentas(vendedorId, perfil === "SUPERVISOR"),
  );
  return (
    <Conversacion
      intenciones={intencionesVisibles(INTENCIONES_DE_VENTAS, perfil, (permiso) =>
        puede(rol, permiso),
      )}
      contexto={contexto.datos}
      cargando={contexto.cargando}
      error={contexto.error}
      saludo="Pregunta qué hacer hoy, con un cliente, una cotización o un lead. Respondo con tus datos de hoy y te digo por qué."
      responderLibre={responderCliente}
    />
  );
}

/**
 * Copiloto de ventas (captura p19-3). Un vendedor pregunta por lo suyo; quien
 * supervisa elige por cuál vendedor pregunta y puede pasar al perfil
 * Supervisor para ver a su equipo.
 */
export function PantallaCopilotoDeVentas() {
  const clienteConsultas = useQueryClient();
  const { usuario, sucursalActivaId } = useSesion();
  const supervisa = usePermiso(PERMISO_SUPERVISAR);
  const usuarios = useLista(repoUsuarios);
  const [perfilElegido, setPerfilElegido] = useState<PerfilDeVentas>("VENDEDOR");
  const [vendedorElegido, setVendedorElegido] = useState<string | undefined>(undefined);

  const vendedores = vendedoresDeSucursal(usuarios.datos, sucursalActivaId);
  const perfil = supervisa ? perfilElegido : "VENDEDOR";
  const vendedorId = supervisa
    ? (
        vendedores.find((v) => v.id === vendedorElegido) ??
        vendedores.find((v) => v.id === usuario?.id) ??
        vendedores[0]
      )?.id
    : usuario?.id;

  return (
    <MarcoDelCopiloto
      titulo="Copiloto de ventas"
      descripcion="Qué hacer hoy, con quién y por qué, con la agenda, las entregas y los clientes del vendedor."
      acciones={
        supervisa ? (
          <SegmentedControl
            etiqueta="Perfil"
            opciones={PERFILES}
            valor={perfil}
            onChange={setPerfilElegido}
          />
        ) : null
      }
    >
      {usuarios.error ? (
        <SectionCard>
          <EstadoError
            error={usuarios.error}
            onReintentar={() =>
              void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
            }
          />
        </SectionCard>
      ) : usuarios.cargando ? (
        <Skeleton className="h-64 w-full" />
      ) : vendedorId === undefined ? (
        <SectionCard>
          <EmptyState
            icono={UsersRound}
            titulo="No hay vendedores activos en esta sucursal"
            descripcion="Elige otra sucursal o activa a un vendedor para preguntar por su día."
          />
        </SectionCard>
      ) : (
        <>
          {supervisa ? (
            <div className="w-full sm:max-w-xs">
              <ListaDesplegable
                id="copiloto-vendedor"
                etiqueta="Vendedor"
                opciones={vendedores.map((v) => ({ valor: v.id, etiqueta: v.nombre }))}
                valor={vendedorId}
                onChange={setVendedorElegido}
              />
            </div>
          ) : null}
          <ConversacionDeVentas
            key={`${sucursalActivaId}|${vendedorId}|${perfil}`}
            vendedorId={vendedorId}
            perfil={perfil}
          />
        </>
      )}
    </MarcoDelCopiloto>
  );
}
