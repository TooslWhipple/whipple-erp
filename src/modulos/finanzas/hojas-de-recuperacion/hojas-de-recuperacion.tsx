"use client";

import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ClipboardList, Plus, Search } from "lucide-react";

import {
  BarraFiltros,
  DataTable,
  EmptyState,
  EstadoError,
  MoneyAmount,
  PageHeader,
  PillsFiltro,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import { formatFecha } from "@/nucleo/formato";
import { usePermiso } from "@/nucleo/sesion/use-sesion";

import {
  ETIQUETA_ESTADO_HOJA,
  ETIQUETA_ORIGEN_HOJA,
  TONO_ESTADO_HOJA,
} from "../dominio/hojas-recuperacion";
import { repoCuentasPorCobrar } from "../datos/repositorios";
import { repoHojasRecuperacion } from "../datos/repositorios-hojas";
import {
  ETIQUETA_PESTANA_HOJAS,
  PESTANAS_HOJAS,
  conteoPorPestanaHoja,
  cuentasElegibles,
  filasDeHojas,
  filtrarHojas,
  type FilaHoja,
  type PestanaHojas,
} from "./agregados";
import { DialogoHoja } from "./dialogo-hoja";
import { PanelHoja } from "./panel-hoja";

/**
 * Hojas de recuperación (captura p11-1): mercancía por recoger o saldos
 * vencidos por cobrar, por estado. La parte de saldo es diseño propio, por
 * validar con Allan.
 */
export function PantallaHojasDeRecuperacion() {
  const hojas = useLista(repoHojasRecuperacion);
  const cuentas = useLista(repoCuentasPorCobrar);
  const clientes = useLista(repoClientes);
  const clienteConsultas = useQueryClient();
  const puedeCrear = usePermiso("finanzas.hojas-recuperacion.crear");
  const fechaHoy = hoy();

  const [pestana, setPestana] = useState<PestanaHojas>("TODAS");
  const [busqueda, setBusqueda] = useState("");
  const [inspector, setInspector] = useState<{ id: string; abierto: boolean } | null>(
    null,
  );
  const [creando, setCreando] = useState(false);

  const consultas = [hojas, cuentas, clientes];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;

  const nombres = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const nombreDe = useCallback((id: string) => nombres.get(id) ?? id, [nombres]);
  const filas = useMemo(
    () => filasDeHojas(hojas.datos, cuentas.datos, nombres),
    [hojas.datos, cuentas.datos, nombres],
  );
  const visibles = filtrarHojas(filas, pestana, busqueda);
  const conteo = conteoPorPestanaHoja(filas, busqueda);
  const elegibles = cuentasElegibles(cuentas.datos, hojas.datos, fechaHoy);
  const filtrando = pestana !== "TODAS" || busqueda.trim() !== "";
  const seleccionada = inspector
    ? filas.find((fila) => fila.hoja.id === inspector.id)
    : undefined;
  const cuentaSeleccionada = seleccionada
    ? cuentas.datos.find((cuenta) => cuenta.id === seleccionada.hoja.cuentaId)
    : undefined;

  const columnas: ColumnDef<FilaHoja>[] = [
    {
      id: "folio",
      header: "Folio",
      accessorFn: (fila) => fila.hoja.folio,
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium">{row.original.hoja.folio}</span>
      ),
    },
    {
      id: "origen",
      header: "Origen",
      accessorFn: (fila) => ETIQUETA_ORIGEN_HOJA[fila.hoja.origen],
    },
    {
      accessorKey: "factura",
      header: "Factura",
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.factura}</span>
      ),
    },
    {
      id: "concepto",
      header: "Artículo o concepto",
      accessorFn: (fila) => fila.hoja.concepto,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="block max-w-64 truncate">{row.original.hoja.concepto}</span>
          <span className="text-xs text-texto-secundario">{row.original.cliente}</span>
        </div>
      ),
    },
    {
      id: "creada",
      header: "Creada",
      accessorFn: (fila) => fila.hoja.creadoEn,
      cell: ({ row }) => formatFecha(row.original.hoja.creadoEn.slice(0, 10)),
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (fila) => fila.hoja.monto,
      cell: ({ row }) => <MoneyAmount valor={row.original.hoja.monto} />,
      meta: { alinear: "derecha" },
    },
    {
      id: "estatus",
      header: "Estatus",
      accessorFn: (fila) => ETIQUETA_ESTADO_HOJA[fila.hoja.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_HOJA[row.original.hoja.estado]}
          etiqueta={ETIQUETA_ESTADO_HOJA[row.original.hoja.estado]}
        />
      ),
    },
  ];

  const botonNueva = (
    <Button onClick={() => setCreando(true)}>
      <Plus aria-hidden />
      Nueva hoja
    </Button>
  );

  return (
    <>
      <PageHeader
        titulo="Hojas de recuperación"
        conteo={hojas.datos.length}
        descripcion="Mercancía por recoger o saldos vencidos por cobrar, desde cobranza o atención al cliente. La parte de saldo es diseño propio, por validar con Allan."
        acciones={
          <SoloConPermiso permiso="finanzas.hojas-recuperacion.crear">
            {botonNueva}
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
        <div className="flex flex-col gap-3">
          <BarraFiltros
            onLimpiar={
              filtrando
                ? () => {
                    setPestana("TODAS");
                    setBusqueda("");
                  }
                : undefined
            }
          >
            <PillsFiltro<PestanaHojas>
              etiqueta="Estatus"
              valor={pestana}
              onChange={setPestana}
              opciones={PESTANAS_HOJAS.map((valor) => ({
                valor,
                etiqueta: ETIQUETA_PESTANA_HOJAS[valor],
                conteo: conteo[valor],
              }))}
            />
          </BarraFiltros>
          <div className="w-full max-w-xs">
            <InputGroup>
              <InputGroupAddon>
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label="Buscar por folio, factura o artículo"
                placeholder="Buscar por folio, factura o artículo"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
              />
            </InputGroup>
          </div>
          <DataTable
            columnas={columnas}
            datos={visibles}
            cargando={cargando}
            idDeFila={(fila) => fila.hoja.id}
            exportar={{ nombreArchivo: "hojas-de-recuperacion" }}
            onFilaClick={(fila) => setInspector({ id: fila.hoja.id, abierto: true })}
            filaActivaId={inspector?.abierto ? inspector.id : undefined}
            filtrosActivos={filtrando}
            onLimpiarFiltros={() => {
              setPestana("TODAS");
              setBusqueda("");
            }}
            ocultarEnMovil={["origen", "creada", "monto"]}
            vacio={
              <EmptyState
                icono={ClipboardList}
                titulo="Todavía no hay hojas de recuperación"
                descripcion="Crea una sobre una cuenta vencida para recoger mercancía o cobrar el saldo."
                accion={puedeCrear ? botonNueva : undefined}
              />
            }
          />
        </div>
      )}

      <PanelHoja
        abierto={inspector?.abierto ?? false}
        onCerrar={() => setInspector((actual) => actual && { ...actual, abierto: false })}
        fila={seleccionada}
        cuenta={cuentaSeleccionada}
      />
      <DialogoHoja
        abierto={creando}
        onAbiertoChange={setCreando}
        elegibles={elegibles}
        nombreDe={nombreDe}
      />
    </>
  );
}
