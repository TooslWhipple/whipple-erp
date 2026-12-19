"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, Plus } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MotivoDeshabilitado,
  PageHeader,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { ahora as ahoraReal, hoy as hoyReal } from "@/nucleo/fechas";
import { formatNumero } from "@/nucleo/formato";
import { repoEmpresas } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import {
  repoApartados,
  repoContratosDeOficina,
  repoEspacios,
  repoSedesDeEspacios,
  repoTarifas,
} from "../datos/repositorios";
import {
  ETIQUETA_ESTADO_DE_OFICINA,
  ETIQUETA_TIPO_DE_ESPACIO,
  TONO_ESTADO_DE_OFICINA,
  contratosVigentesDeOficina,
  esSala,
  estadoDeOficina,
  tarifaDe,
  textoDeTarifa,
} from "../dominio/oficinas";
import type { EstadoDeOficina } from "../dominio/tipos";
import { AltaDeOficina } from "./alta-de-oficina";

interface FilaDeEspacio {
  id: string;
  sede: string;
  piso: string;
  nombre: string;
  tipo: string;
  estado?: EstadoDeOficina;
  publicado: boolean;
  tarifa?: string;
}

const COLUMNAS: ColumnDef<FilaDeEspacio>[] = [
  { id: "sede", header: "Sede", accessorFn: (fila) => fila.sede },
  { id: "piso", header: "Piso", accessorFn: (fila) => fila.piso },
  {
    id: "nombre",
    header: "Nombre",
    accessorFn: (fila) => fila.nombre,
    cell: ({ row }) => <span className="font-medium">{row.original.nombre}</span>,
  },
  { id: "tipo", header: "Tipo", accessorFn: (fila) => fila.tipo },
  {
    id: "estado",
    header: "Estado",
    accessorFn: (fila) =>
      fila.estado ? ETIQUETA_ESTADO_DE_OFICINA[fila.estado] : "Sala",
    cell: ({ row }) =>
      row.original.estado ? (
        <StatusChip
          tono={TONO_ESTADO_DE_OFICINA[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_DE_OFICINA[row.original.estado]}
        />
      ) : (
        <span className="text-texto-secundario">Se reserva por hora</span>
      ),
  },
  {
    id: "publicacion",
    header: "Publicación",
    accessorFn: (fila) => (fila.publicado ? "Publicado" : "Borrador"),
    cell: ({ row }) => (
      <StatusChip
        tono={row.original.publicado ? "verde" : "neutro"}
        etiqueta={row.original.publicado ? "Publicado" : "Borrador"}
      />
    ),
  },
  {
    id: "tarifa",
    header: "Tarifa",
    accessorFn: (fila) => fila.tarifa ?? "",
    cell: ({ row }) =>
      row.original.tarifa ? (
        <span className="whitespace-nowrap tabular-nums">{row.original.tarifa}</span>
      ) : (
        <span className="text-atencion">Sin tarifa</span>
      ),
    meta: { alinear: "derecha" },
  },
];

const MOTIVO_SIN_SUCURSAL = "Elige una sucursal para dar de alta espacios.";

/**
 * Alta de oficina y contrato (sub-plan 12b, captura p29-2): la lista de los
 * espacios de la sucursal y, al elegir uno o «Nueva oficina», su alta con
 * tarifa, publicación y contrato.
 */
export function PantallaOficinas() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const sedes = useLista(repoSedesDeEspacios);
  const espacios = useLista(repoEspacios);
  const tarifas = useLista(repoTarifas);
  const contratos = useLista(repoContratosDeOficina);
  const apartados = useLista(repoApartados);
  const clientes = useLista(repoClientes);
  const empresas = useLista(repoEmpresas);
  const consultas = [sedes, espacios, tarifas, contratos, apartados, clientes, empresas];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const [editando, setEditando] = useState<{ id?: string } | null>(null);

  const hoy = hoyReal();
  const ahora = ahoraReal();
  const datosDeCliente = useMemo(
    () =>
      new Map(
        clientes.datos.map((cliente) => [
          cliente.id,
          { nombre: cliente.nombre, rfc: cliente.rfc },
        ]),
      ),
    [clientes.datos],
  );
  const opcionesDeCliente = clientes.datos
    .filter((cliente) => cliente.activo)
    .map((cliente) => ({
      valor: cliente.id,
      etiqueta: cliente.nombre,
      descripcion: cliente.rfc,
    }));

  const sedePorId = new Map(sedes.datos.map((sede) => [sede.id, sede]));
  const filas: FilaDeEspacio[] = espacios.datos.map((espacio) => {
    const sede = sedePorId.get(espacio.sedeId);
    const tarifa = tarifaDe(tarifas.datos, espacio.sedeId, espacio.tipo);
    return {
      id: espacio.id,
      sede: sede?.nombre ?? espacio.sedeId,
      piso: sede?.pisos.find((p) => p.id === espacio.pisoId)?.nombre ?? espacio.pisoId,
      nombre: espacio.nombre,
      tipo: ETIQUETA_TIPO_DE_ESPACIO[espacio.tipo],
      ...(esSala(espacio.tipo)
        ? {}
        : {
            estado: estadoDeOficina(
              espacio.id,
              contratos.datos,
              apartados.datos,
              hoy,
              ahora,
            ),
          }),
      publicado: espacio.estado === "PUBLICADO",
      ...(tarifa
        ? {
            tarifa: textoDeTarifa(tarifa),
          }
        : {}),
    };
  });
  const oficinas = filas.filter((fila) => fila.estado !== undefined);
  const elegido = editando?.id
    ? espacios.datos.find((espacio) => espacio.id === editando.id)
    : undefined;
  // Un espacio que ya no se ve (p. ej. al cambiar de sucursal) regresa a la lista.
  const enEdicion =
    editando !== null && (editando.id === undefined || elegido !== undefined);
  // Con «Todas» se consulta, pero no se escribe: ni alta nueva ni cambios.
  const motivoSinSucursal = sucursalActivaId === null ? MOTIVO_SIN_SUCURSAL : undefined;

  const botonNueva = (
    <SoloConPermiso permiso="espacios.oficinas.crear">
      <div className="flex flex-col items-end gap-1">
        <Button
          disabled={motivoSinSucursal !== undefined}
          aria-describedby={motivoSinSucursal ? "motivo-nueva-oficina" : undefined}
          onClick={() => setEditando({})}
        >
          <Plus aria-hidden />
          Nueva oficina
        </Button>
        {motivoSinSucursal ? (
          <MotivoDeshabilitado id="motivo-nueva-oficina" motivo={motivoSinSucursal} />
        ) : null}
      </div>
    </SoloConPermiso>
  );

  return (
    <>
      <PageHeader
        titulo="Alta de oficina y contrato"
        conteo={cargando ? undefined : espacios.datos.length}
        descripcion="Oficinas y salas de cada sede: datos, tarifa, publicación y contrato."
        acciones={enEdicion ? null : botonNueva}
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : enEdicion && !cargando ? (
        <AltaDeOficina
          key={editando.id ?? "nueva"}
          espacio={elegido}
          sedes={sedes.datos}
          espacios={espacios.datos}
          tarifas={tarifas.datos}
          contratos={contratos.datos}
          apartados={apartados.datos}
          clientes={opcionesDeCliente}
          datosDeCliente={datosDeCliente}
          empresa={empresas.datos[0]}
          hoy={hoy}
          ahora={ahora}
          motivoSinSucursal={motivoSinSucursal}
          onVolver={() => setEditando(null)}
          onGuardado={(id) => setEditando({ id })}
        />
      ) : (
        <div className="space-y-4">
          <KpiRow>
            <KpiCard
              etiqueta="Publicados"
              valor={formatNumero(filas.filter((fila) => fila.publicado).length)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Borradores"
              valor={formatNumero(filas.filter((fila) => !fila.publicado).length)}
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Oficinas libres"
              valor={formatNumero(
                oficinas.filter((fila) => fila.estado === "LIBRE").length,
              )}
              tono="positivo"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Contratos vigentes"
              valor={formatNumero(
                contratosVigentesDeOficina(contratos.datos, hoy).length,
              )}
              cargando={cargando}
            />
          </KpiRow>
          {!cargando && filas.length === 0 ? (
            <EmptyState
              icono={Building2}
              titulo="No hay espacios en esta sucursal"
              descripcion="Da de alta la primera oficina o sala de una sede."
              accion={botonNueva}
            />
          ) : (
            <DataTable
              columnas={COLUMNAS}
              datos={filas}
              cargando={cargando}
              busqueda={{ marcador: "Buscar por sede, piso o nombre" }}
              onFilaClick={(fila) => setEditando({ id: fila.id })}
              idDeFila={(fila) => fila.id}
              ocultarEnMovil={["estado", "publicacion", "tarifa"]}
            />
          )}
        </div>
      )}
    </>
  );
}
