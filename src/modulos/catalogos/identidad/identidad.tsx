"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Fingerprint, Search } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  PageHeader,
  StatusChip,
} from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RAIZ_CONSULTAS, useLista } from "@/nucleo/datos/hooks";
import { formatNumero } from "@/nucleo/formato";
import { repoUsuarios } from "@/nucleo/sesion/repositorios";

import { repoClientes } from "../datos/repositorios";
import {
  buscarRegistros,
  conteoPorPestana,
  filasDeRegistros,
  puntajeDeFila,
  registrosDePestana,
  type FilaDeRegistro,
  type PestanaIdentidad,
} from "./agregados";
import {
  ETIQUETA_FUENTE,
  ETIQUETA_SITUACION,
  UMBRAL_DE_CRUCE_FUERTE,
} from "./dominio/coincidencia";
import { repoFuentesDeCliente } from "./datos/repositorios";
import { PanelCruce } from "./panel-cruce";

const PESTANAS: readonly { valor: PestanaIdentidad; etiqueta: string }[] = [
  { valor: "POR_REVISAR", etiqueta: "Por revisar" },
  { valor: "VINCULADOS", etiqueta: "Vinculados" },
  { valor: "SIN_COINCIDENCIA", etiqueta: "Sin coincidencia" },
  { valor: "HISTORIAL", etiqueta: "Historial" },
];

/**
 * Identidad de clientes (UNICO; decisión 8 del sub-plan 08 del catálogo 88;
 * sin captura: diseño propio, por validar con Allan). Las fuentes (CRM,
 * facturación y WhatsApp) son simuladas.
 */
export function PantallaIdentidad() {
  const registros = useLista(repoFuentesDeCliente);
  const clientes = useLista(repoClientes);
  const usuarios = useLista(repoUsuarios);
  const clienteConsultas = useQueryClient();
  const [pestana, setPestana] = useState<PestanaIdentidad>("POR_REVISAR");
  const [busqueda, setBusqueda] = useState("");
  const [abiertoId, setAbiertoId] = useState<string | null>(null);

  const filas = useMemo(
    () => filasDeRegistros(registros.datos, clientes.datos),
    [registros.datos, clientes.datos],
  );
  const conteo = conteoPorPestana(filas);
  const visibles = buscarRegistros(registrosDePestana(filas, pestana), busqueda);
  const abierta = filas.find((fila) => fila.registro.id === abiertoId);
  const cargando = registros.cargando || clientes.cargando;
  const error = registros.error ?? clientes.error;
  const nombres = new Map(usuarios.datos.map((u) => [u.id, u.nombre]));

  const columnas: ColumnDef<FilaDeRegistro>[] = [
    {
      id: "fuente",
      header: "Fuente",
      accessorFn: (fila) => ETIQUETA_FUENTE[fila.registro.fuente],
    },
    {
      id: "nombre",
      header: "Nombre",
      accessorFn: (fila) => fila.registro.nombre,
      cell: ({ row }) => (
        <span className="block max-w-72 truncate font-medium">
          {row.original.registro.nombre}
        </span>
      ),
    },
    {
      id: "rfc",
      header: "RFC",
      accessorFn: (fila) => fila.registro.rfc ?? "",
      cell: ({ row }) => (
        <span className="font-mono text-xs">
          {row.original.registro.rfc ?? "Sin RFC"}
        </span>
      ),
    },
    {
      id: "telefono",
      header: "Teléfono",
      accessorFn: (fila) => fila.registro.telefono ?? "",
    },
    {
      id: "situacion",
      header: "Situación",
      accessorFn: (fila) => ETIQUETA_SITUACION[fila.situacion.tipo],
      cell: ({ row }) => {
        const puntaje = puntajeDeFila(row.original);
        return puntaje > 0 ? (
          <StatusChip
            tono={puntaje >= UMBRAL_DE_CRUCE_FUERTE ? "rojo" : "ambar"}
            etiqueta={`${puntaje} puntos`}
          />
        ) : (
          <StatusChip
            tono={row.original.situacion.tipo === "VINCULADO" ? "verde" : "neutro"}
            etiqueta={ETIQUETA_SITUACION[row.original.situacion.tipo]}
          />
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Identidad de clientes"
        conteo={registros.datos.length}
        descripcion="Cruza los registros de CRM, facturación y WhatsApp con el catálogo. Un RFC idéntico (no genérico) vincula solo; RFC distintos nunca se cruzan; sin RFC suman 60 puntos el teléfono igual y 50 o 30 el nombre muy parecido o parecido. Desde 50 puntos el registro entra a la cola y desde 80 es un cruce fuerte. Unir solo vincula. Diseño propio, por validar con Allan."
        acciones={<Badge variant="outline">Conexión de demostración</Badge>}
      />

      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : (
        <>
          <KpiRow>
            <KpiCard
              etiqueta="Por revisar"
              valor={formatNumero(conteo.POR_REVISAR)}
              tono={conteo.POR_REVISAR > 0 ? "alerta" : "neutro"}
              cargando={cargando}
              onClick={() => setPestana("POR_REVISAR")}
              activo={pestana === "POR_REVISAR"}
            />
            <KpiCard
              etiqueta="Vinculados"
              valor={formatNumero(conteo.VINCULADOS)}
              cargando={cargando}
              onClick={() => setPestana("VINCULADOS")}
              activo={pestana === "VINCULADOS"}
            />
            <KpiCard
              etiqueta="Sin coincidencia"
              valor={formatNumero(conteo.SIN_COINCIDENCIA)}
              cargando={cargando}
              onClick={() => setPestana("SIN_COINCIDENCIA")}
              activo={pestana === "SIN_COINCIDENCIA"}
            />
            <KpiCard
              etiqueta="Decididos"
              valor={formatNumero(conteo.HISTORIAL)}
              cargando={cargando}
              onClick={() => setPestana("HISTORIAL")}
              activo={pestana === "HISTORIAL"}
            />
          </KpiRow>

          <Tabs
            value={pestana}
            onValueChange={(valor) =>
              setPestana(PESTANAS.find((p) => p.valor === valor)?.valor ?? "POR_REVISAR")
            }
          >
            <TabsList>
              {PESTANAS.map((p) => (
                <TabsTrigger key={p.valor} value={p.valor}>
                  {p.etiqueta} ({conteo[p.valor]})
                </TabsTrigger>
              ))}
            </TabsList>
            {PESTANAS.map((p) => (
              <TabsContent key={p.valor} value={p.valor} className="flex flex-col gap-3">
                <div className="w-full max-w-xs">
                  <InputGroup>
                    <InputGroupAddon>
                      <Search aria-hidden />
                    </InputGroupAddon>
                    <InputGroupInput
                      type="search"
                      aria-label="Buscar por nombre o RFC"
                      placeholder="Buscar por nombre o RFC"
                      value={busqueda}
                      onChange={(evento) => setBusqueda(evento.target.value)}
                    />
                  </InputGroup>
                </div>
                <DataTable
                  columnas={columnas}
                  datos={visibles}
                  cargando={cargando}
                  idDeFila={(fila) => fila.registro.id}
                  filaActivaId={abierta?.registro.id}
                  onFilaClick={(fila) => setAbiertoId(fila.registro.id)}
                  exportar={{ nombreArchivo: "identidad-de-clientes" }}
                  filtrosActivos={busqueda.trim() !== ""}
                  onLimpiarFiltros={() => setBusqueda("")}
                  ocultarEnMovil={["rfc", "telefono"]}
                  vacio={
                    <EmptyState
                      icono={Fingerprint}
                      titulo={
                        p.valor === "POR_REVISAR"
                          ? "No hay cruces por revisar"
                          : "No hay registros en esta pestaña"
                      }
                      descripcion="Los registros de las fuentes aparecen aquí según su coincidencia con el catálogo."
                    />
                  }
                />
              </TabsContent>
            ))}
          </Tabs>
        </>
      )}

      <PanelCruce
        key={abierta?.registro.id ?? "ninguno"}
        fila={abierta}
        clientes={clientes.datos}
        nombreUsuario={(id) => nombres.get(id) ?? id}
        onCerrar={() => setAbiertoId(null)}
      />
    </>
  );
}
