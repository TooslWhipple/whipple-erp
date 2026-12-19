"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, ScanSearch, Search } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy as hoyReal } from "@/nucleo/fechas";

import { repoActivos, repoTiposDeEquipo } from "../datos/repositorios";
import {
  ETIQUETA_ESTATUS_ACTIVO,
  MINIMO_BUSQUEDA,
  TONO_ESTATUS_ACTIVO,
  describirUbicacion,
  tipoDe,
} from "../dominio/activos";
import { activosRecientes, resultadosDeBusqueda, type FilaActivo } from "./agregados";
import { DialogoActivo } from "./dialogo-activo";
import { FichaActivo } from "./ficha-activo";
import { BloqueRecall } from "./recall";

/**
 * Activos por serie (captura `p04-3`): búsqueda con mínimo tres caracteres,
 * ficha del activo con su historial, alta y edición, y el recall de proveedor.
 */
export function PantallaActivos() {
  const clienteConsultas = useQueryClient();
  const activos = useLista(repoActivos);
  const tipos = useLista(repoTiposDeEquipo);
  const hoy = hoyReal();
  const [texto, setTexto] = useState("");
  const [seleccionId, setSeleccionId] = useState<string | undefined>(undefined);
  const [creando, setCreando] = useState(false);

  const error = activos.error ?? tipos.error;
  const cargando = activos.cargando || tipos.cargando;
  const resultados = cargando
    ? []
    : resultadosDeBusqueda(activos.datos, tipos.datos, texto);
  const filas = cargando
    ? []
    : (resultados ?? activosRecientes(activos.datos, tipos.datos));
  const ficha = cargando ? undefined : activos.datos.find((a) => a.id === seleccionId);

  const columnas: ColumnDef<FilaActivo>[] = [
    {
      id: "serie",
      header: "Serie",
      accessorFn: (f) => f.activo.serie,
      cell: ({ row }) => (
        <span className="font-medium text-texto tabular-nums">
          {row.original.activo.serie}
        </span>
      ),
    },
    {
      id: "tipo",
      header: "Tipo",
      accessorFn: (f) => f.tipo.nombre,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-texto">{row.original.tipo.nombre}</span>
          <span className="truncate text-xs text-texto-secundario">
            {row.original.activo.descripcion}
          </span>
        </span>
      ),
    },
    {
      id: "ubicacion",
      header: "Ubicación",
      accessorFn: (f) => describirUbicacion(f.activo.ubicacion),
    },
    { id: "zona", header: "Zona", accessorFn: (f) => f.activo.zona },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (f) => ETIQUETA_ESTATUS_ACTIVO[f.activo.estatus],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTATUS_ACTIVO[row.original.activo.estatus]}
          etiqueta={ETIQUETA_ESTATUS_ACTIVO[row.original.activo.estatus]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Activos por serie"
        conteo={activos.datos.length}
        descripcion="Busca un equipo o una pieza por su número de serie y ve dónde está y por dónde ha pasado."
        acciones={
          <SoloConPermiso permiso="mantenimiento.activos.crear">
            <Button onClick={() => setCreando(true)}>
              <Plus /> Alta de activo
            </Button>
          </SoloConPermiso>
        }
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <SectionCard titulo="Búsqueda por número de serie">
            <div className="space-y-3">
              <InputGroup className="max-w-md">
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  aria-label="Número de serie"
                  placeholder="Ej. REG-2023"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                />
              </InputGroup>
              {resultados === null ? (
                <p className="text-sm text-texto-secundario">
                  Escribe al menos {MINIMO_BUSQUEDA} caracteres del número de serie.
                  Mientras tanto, estos son los activos más recientes.
                </p>
              ) : null}
              <DataTable
                columnas={columnas}
                datos={filas}
                cargando={cargando}
                idDeFila={(f) => f.activo.id}
                exportar={{
                  nombreArchivo:
                    resultados === null ? "activos-recientes" : "activos-por-serie",
                }}
                onFilaClick={(f) => setSeleccionId(f.activo.id)}
                filaActivaId={seleccionId}
                ocultarEnMovil={["zona"]}
                vacio={
                  <EmptyState
                    icono={ScanSearch}
                    titulo={
                      resultados === null
                        ? "Aún no hay activos"
                        : "Ninguna serie coincide"
                    }
                    descripcion={
                      resultados === null
                        ? "Da de alta un activo para verlo aquí."
                        : "Revisa el número o busca solo una parte de él."
                    }
                  />
                }
              />
            </div>
          </SectionCard>
          <BloqueRecall />
        </div>
      )}
      {ficha ? (
        <FichaActivo
          activo={ficha}
          tipo={tipoDe(tipos.datos, ficha.tipoClave)}
          hoy={hoy}
          onCerrar={() => setSeleccionId(undefined)}
        />
      ) : null}
      <DialogoActivo abierto={creando} onAbiertoChange={setCreando} />
    </>
  );
}
