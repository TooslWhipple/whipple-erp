"use client";

import { useState } from "react";
import { Link2, Pencil, Plus, Trash2 } from "lucide-react";

import {
  DialogoConfirmar,
  EmptyState,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useMutacion } from "@/nucleo/datos/hooks";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import { describirRegla, type ReglaDeCobranza } from "../dominio/cobranza";
import { alternarRegla, eliminarRegla } from "../datos/servicios-cobranza-automatica";
import { DialogoRegla } from "./dialogo-regla";

/**
 * Las reglas de la sucursal como en la captura p09-2: «Si … es … a N Días
 * enviar: …» con su estado. Con permiso de edición se dan de alta, se editan,
 * se activan o desactivan y se borran con confirmación.
 */
export function ListaDeReglas({
  reglas,
  sinSucursal,
}: {
  reglas: readonly ReglaDeCobranza[];
  sinSucursal: boolean;
}) {
  const puedeEditar = usePermiso("finanzas.cobranza-automatica.editar");
  const [captura, setCaptura] = useState<{ regla?: ReglaDeCobranza } | null>(null);
  const [borrando, setBorrando] = useState<ReglaDeCobranza | null>(null);
  const alternar = useMutacion({
    ejecutar: (id: string) => alternarRegla(id),
    exito: (regla) => (regla.activa ? "Regla activada." : "Regla desactivada."),
  });
  const borrar = useMutacion({
    ejecutar: (id: string) => eliminarRegla(id),
    exito: "Regla borrada.",
  });
  const editable = puedeEditar && !sinSucursal;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <SoloConPermiso permiso="finanzas.cobranza-automatica.editar">
          <Button
            disabled={sinSucursal}
            title={sinSucursal ? "Elige una sucursal" : undefined}
            onClick={() => setCaptura({})}
          >
            <Plus aria-hidden />
            Nueva regla
          </Button>
        </SoloConPermiso>
      </div>
      {reglas.length === 0 ? (
        <EmptyState
          icono={Link2}
          titulo="Sin reglas de cobranza"
          descripcion="Crea una regla para que la corrida diaria mande recordatorios."
        />
      ) : (
        <ul className="flex flex-col divide-y divide-borde rounded-lg border border-borde bg-superficie">
          {reglas.map((regla) => (
            <li
              key={regla.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-sm">{describirRegla(regla)}</span>
                <span className="text-xs text-texto-secundario">
                  {regla.canal === "WHATSAPP" ? "WhatsApp" : "Correo"}
                  {regla.incluirLiga ? " · con liga de pago" : ""}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <StatusChip
                  tono={regla.activa ? "verde" : "neutro"}
                  etiqueta={regla.activa ? "Activo" : "Inactivo"}
                />
                {editable ? (
                  <>
                    <Switch
                      checked={regla.activa}
                      disabled={alternar.pendiente}
                      aria-label={
                        regla.activa ? "Desactivar la regla" : "Activar la regla"
                      }
                      onCheckedChange={() => void alternar.ejecutar(regla.id)}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Editar la regla"
                      onClick={() => setCaptura({ regla })}
                    >
                      <Pencil aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Borrar la regla"
                      onClick={() => setBorrando(regla)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      <DialogoRegla
        abierto={captura !== null}
        onAbiertoChange={(abrir) => !abrir && setCaptura(null)}
        regla={captura?.regla}
      />
      <DialogoConfirmar
        abierto={borrando !== null}
        onAbiertoChange={(abrir) => !abrir && setBorrando(null)}
        destructivo
        titulo="¿Borrar la regla?"
        descripcion={
          borrando
            ? `${describirRegla(borrando)}. Su historial de envíos se conserva.`
            : ""
        }
        textoConfirmar="Borrar regla"
        onConfirmar={async () => {
          if (!borrando) return;
          const resultado = await borrar.ejecutar(borrando.id);
          if (resultado.ok) setBorrando(null);
        }}
      />
    </div>
  );
}
