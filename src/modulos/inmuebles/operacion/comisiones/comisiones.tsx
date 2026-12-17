"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { HandCoins, Settings2 } from "lucide-react";

import {
  DataTable,
  DialogoConfirmar,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  MoneyAmount,
  MotivoDeshabilitado,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { hoy } from "@/nucleo/fechas";
import {
  formatCantidad,
  formatFecha,
  formatMoneda,
  formatNumero,
} from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";
import { useSesion } from "@/nucleo/sesion/use-sesion";

import { repoContratos } from "../../datos/repositorios";
import {
  ETIQUETA_CONCEPTO_DE_COMISION,
  TONO_CONCEPTO_DE_COMISION,
  esquemaDe,
  totalesDeComisiones,
} from "../dominio/comisiones";
import type { Comision } from "../dominio/tipos";
import { repoComisiones, repoEsquemasDeComisiones } from "../datos/repositorios";
import { marcarComisionPagada } from "../datos/servicios-comisiones";
import {
  detalleDeComisiones,
  estadoDeCuentaPorUsuario,
  type EstadoDeCuentaDeComisiones,
} from "./agregados";
import { DialogoEsquema } from "./dialogo-esquema";

const PERMISO_CONFIGURAR = "inmuebles.comisiones.configurar";
const MOTIVO_SIN_SUCURSAL = "Elige una sucursal";

/**
 * Comisiones del equipo comercial (sub-plan 12, decisiones 13 y 14): el
 * estado de cuenta por usuario, el detalle por contrato y concepto, marcar
 * pagadas y el esquema de la sucursal activa.
 */
export function PantallaComisiones() {
  const clienteConsultas = useQueryClient();
  const { sucursalActivaId } = useSesion();
  const comisiones = useLista(repoComisiones);
  const contratos = useLista(repoContratos);
  const usuarios = useLista(repoUsuarios);
  const esquemas = useLista(repoEsquemasDeComisiones);
  const consultas = [comisiones, contratos, usuarios, esquemas];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const fechaHoy = hoy();

  const [editandoEsquema, setEditandoEsquema] = useState(false);
  const [porPagar, setPorPagar] = useState<Comision | undefined>(undefined);

  const nombreDeUsuario = useMemo(
    () => new Map(usuarios.datos.map((usuario) => [usuario.id, usuario.nombre])),
    [usuarios.datos],
  );
  const folioDeContrato = useMemo(
    () => new Map(contratos.datos.map((contrato) => [contrato.id, contrato.folio])),
    [contratos.datos],
  );
  const esquema = esquemaDe(esquemas.datos, sucursalActivaId);
  const totales = totalesDeComisiones(comisiones.datos);
  const porUsuario = estadoDeCuentaPorUsuario(comisiones.datos);
  const detalle = detalleDeComisiones(comisiones.datos);

  const pagar = useMutacion({
    ejecutar: (comisionId: string) => marcarComisionPagada(comisionId, fechaHoy),
    exito: "Comisión marcada como pagada.",
  });

  const columnasUsuario: ColumnDef<EstadoDeCuentaDeComisiones>[] = [
    {
      id: "usuario",
      header: "Usuario",
      accessorFn: (fila) => nombreDeUsuario.get(fila.usuarioId) ?? fila.usuarioId,
    },
    {
      id: "generado",
      header: "Generado",
      accessorFn: (fila) => fila.generado,
      cell: ({ row }) => <MoneyAmount valor={row.original.generado} />,
    },
    {
      id: "pagado",
      header: "Pagado",
      accessorFn: (fila) => fila.pagado,
      cell: ({ row }) => <MoneyAmount valor={row.original.pagado} />,
    },
    {
      id: "pendiente",
      header: "Pendiente",
      accessorFn: (fila) => fila.pendiente,
      cell: ({ row }) => <MoneyAmount valor={row.original.pendiente} />,
    },
    {
      id: "comisiones",
      header: "Comisiones",
      accessorFn: (fila) => fila.comisiones,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.comisiones)}</span>
      ),
    },
  ];

  const columnasDetalle: ColumnDef<Comision>[] = [
    {
      id: "contrato",
      header: "Contrato",
      accessorFn: (c) => folioDeContrato.get(c.contratoId) ?? c.contratoId,
      cell: ({ row }) => (
        <span className="font-mono text-xs">
          {folioDeContrato.get(row.original.contratoId) ?? row.original.contratoId}
        </span>
      ),
    },
    {
      id: "usuario",
      header: "Usuario",
      accessorFn: (c) => nombreDeUsuario.get(c.usuarioId) ?? c.usuarioId,
    },
    {
      id: "concepto",
      header: "Concepto",
      accessorFn: (c) => ETIQUETA_CONCEPTO_DE_COMISION[c.concepto],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_CONCEPTO_DE_COMISION[row.original.concepto]}
          etiqueta={ETIQUETA_CONCEPTO_DE_COMISION[row.original.concepto]}
        />
      ),
    },
    {
      id: "monto",
      header: "Monto",
      accessorFn: (c) => c.monto,
      cell: ({ row }) => <MoneyAmount valor={row.original.monto} />,
    },
    {
      id: "base",
      header: "Base",
      accessorFn: (c) => c.base,
      cell: ({ row }) => <MoneyAmount valor={row.original.base} />,
    },
    {
      id: "porcentaje",
      header: "%",
      accessorFn: (c) => c.porcentaje,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatNumero(row.original.porcentaje)}%</span>
      ),
    },
    {
      id: "generada",
      header: "Generada",
      accessorFn: (c) => c.generadaEl,
      cell: ({ row }) => (
        <span className="tabular-nums">{formatFecha(row.original.generadaEl)}</span>
      ),
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (c) => c.pagadaEl ?? "",
      cell: ({ row }) =>
        row.original.pagadaEl ? (
          <StatusChip
            tono="verde"
            etiqueta={`Pagada ${formatFecha(row.original.pagadaEl)}`}
          />
        ) : (
          <SoloConPermiso
            permiso={PERMISO_CONFIGURAR}
            alterno={<StatusChip tono="ambar" etiqueta="Pendiente" />}
          >
            <Button size="sm" variant="outline" onClick={() => setPorPagar(row.original)}>
              Marcar pagada
            </Button>
          </SoloConPermiso>
        ),
    },
  ];

  const sinComisiones = !cargando && comisiones.datos.length === 0;

  return (
    <>
      <PageHeader
        titulo="Comisiones"
        descripcion={
          cargando
            ? "Comisiones del equipo comercial al firmar un contrato."
            : sucursalActivaId === null
              ? "Comisiones de todas las sucursales. Elige una sucursal para ver y editar su esquema."
              : `Esquema de la sucursal: asesor ${formatNumero(esquema.asesorPct)}%, bono sin excepción ${formatNumero(esquema.bonoSinExcepcionPct)}% y mando medio ${formatNumero(esquema.mandoMedioPct)}% sobre la renta de los meses cobrados del primer año.`
        }
        acciones={
          <SoloConPermiso permiso={PERMISO_CONFIGURAR}>
            <div className="flex flex-col items-end gap-1">
              <Button
                variant="outline"
                disabled={cargando || sucursalActivaId === null}
                aria-describedby={
                  sucursalActivaId === null ? "motivo-esquema" : undefined
                }
                onClick={() => setEditandoEsquema(true)}
              >
                <Settings2 aria-hidden />
                Esquema
              </Button>
              {sucursalActivaId === null ? (
                <MotivoDeshabilitado id="motivo-esquema" motivo={MOTIVO_SIN_SUCURSAL} />
              ) : null}
            </div>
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
      ) : sinComisiones ? (
        <EmptyState
          icono={HandCoins}
          titulo="Sin comisiones todavía"
          descripcion="Se generan al firmar un contrato que nace de una cotización de un vendedor."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <KpiRow>
            <KpiCard
              etiqueta="Generado"
              valor={formatMoneda(totales.generado)}
              subtexto={
                cargando
                  ? undefined
                  : formatCantidad(comisiones.datos.length, "comisión", "comisiones")
              }
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Pagado"
              valor={formatMoneda(totales.pagado)}
              tono="positivo"
              cargando={cargando}
            />
            <KpiCard
              etiqueta="Pendiente"
              valor={formatMoneda(totales.pendiente)}
              tono={totales.pendiente > 0 ? "alerta" : "neutro"}
              cargando={cargando}
            />
          </KpiRow>
          <SectionCard titulo="Estado de cuenta por usuario" sinPadding>
            <DataTable
              columnas={columnasUsuario}
              datos={porUsuario}
              cargando={cargando}
              idDeFila={(fila) => fila.usuarioId}
              ocultarEnMovil={["comisiones"]}
            />
          </SectionCard>
          <SectionCard titulo="Detalle por contrato y concepto" sinPadding>
            <DataTable
              columnas={columnasDetalle}
              datos={detalle}
              cargando={cargando}
              tamanoPagina={15}
              busqueda={{ marcador: "Buscar contrato o usuario" }}
              exportar={{ nombreArchivo: `comisiones-${fechaHoy}` }}
              idDeFila={(c) => c.id}
              ocultarEnMovil={["base", "porcentaje", "generada"]}
            />
          </SectionCard>
        </div>
      )}
      <DialogoEsquema
        abierto={editandoEsquema}
        onAbiertoChange={setEditandoEsquema}
        esquema={esquema}
        usuarios={usuarios.datos.filter(
          (usuario) => usuario.esVendedor && usuario.activo,
        )}
      />
      <DialogoConfirmar
        abierto={porPagar !== undefined}
        onAbiertoChange={(abierto) => {
          if (!abierto) setPorPagar(undefined);
        }}
        titulo="Marcar pagada"
        descripcion={
          porPagar
            ? `${ETIQUETA_CONCEPTO_DE_COMISION[porPagar.concepto]} de ${nombreDeUsuario.get(porPagar.usuarioId) ?? porPagar.usuarioId} por ${formatMoneda(porPagar.monto)}, con fecha de hoy.`
            : ""
        }
        textoConfirmar="Marcar pagada"
        onConfirmar={async () => {
          if (!porPagar) return;
          const resultado = await pagar.ejecutar(porPagar.id);
          if (resultado.ok) setPorPagar(undefined);
        }}
      />
    </>
  );
}
