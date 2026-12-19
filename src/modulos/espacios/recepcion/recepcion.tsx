"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, CalendarClock, UserPlus, Users } from "lucide-react";

import {
  DataTable,
  EmptyState,
  EstadoError,
  KpiCard,
  KpiRow,
  ListaDesplegable,
  MotivoDeshabilitado,
  PageHeader,
  SectionCard,
  SoloConPermiso,
  StatusChip,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { repoClientes } from "@/modulos/catalogos";
import { RAIZ_CONSULTAS, useLista, useMutacion } from "@/nucleo/datos/hooks";
import { ahora as ahoraReal, hoy as hoyReal } from "@/nucleo/fechas";
import { formatFechaLarga, formatNumero } from "@/nucleo/formato";

import {
  repoEspacios,
  repoReservasDeSala,
  repoSedesDeEspacios,
  repoVisitas,
} from "../datos/repositorios";
import {
  checkInDeReserva,
  checkOutDeReserva,
  registrarSalidaDeVisita,
} from "../datos/servicios-reservas";
import {
  puedeHacerCheckIn,
  puedeHacerCheckOut,
  textoDeEstancia,
} from "../dominio/recepcion";
import {
  ETIQUETA_ESTADO_DE_RESERVA,
  TONO_ESTADO_DE_RESERVA,
  textoDeHora,
} from "../dominio/salas";
import type { ReservaDeSala, VisitaDeRecepcion } from "../dominio/tipos";
import { indicadoresDeRecepcion, reservasDelDia, visitasDeLaSede } from "./agregados";
import { DialogoVisita } from "./dialogo-visita";

const PERMISO_OPERAR = "espacios.recepcion.operar";

/** Un botón de la recepción con su motivo visible cuando no se puede usar. */
function AccionConMotivo({
  id,
  texto,
  motivo,
  pendiente,
  onClick,
}: {
  id: string;
  texto: string;
  motivo: string | null;
  pendiente: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        variant="outline"
        disabled={motivo !== null || pendiente}
        aria-describedby={motivo ? id : undefined}
        onClick={onClick}
      >
        {texto}
      </Button>
      {motivo ? <MotivoDeshabilitado id={id} motivo={motivo} /> : null}
    </div>
  );
}

/**
 * Recepción y check-in (sub-plan 12b, decisión 9; sin captura, diseño
 * propio): el registro de visitantes de una sede con su salida, y el check-in
 * y check-out de las reservas de sala del día según sus reglas de horario.
 */
export function PantallaRecepcion() {
  const clienteConsultas = useQueryClient();
  const sedes = useLista(repoSedesDeEspacios);
  const espacios = useLista(repoEspacios);
  const reservas = useLista(repoReservasDeSala);
  const visitas = useLista(repoVisitas);
  const clientes = useLista(repoClientes);
  const consultas = [sedes, espacios, reservas, visitas, clientes];
  const cargando = consultas.some((consulta) => consulta.cargando);
  const error = consultas.find((consulta) => consulta.error !== null)?.error ?? null;
  const [sedeElegidaId, setSedeElegidaId] = useState<string | undefined>(undefined);
  const [registrando, setRegistrando] = useState(false);

  const hoy = hoyReal();
  const ahora = ahoraReal();
  const sede = sedes.datos.find((s) => s.id === sedeElegidaId) ?? sedes.datos[0];
  const nombreDeCliente = useMemo(
    () => new Map(clientes.datos.map((cliente) => [cliente.id, cliente.nombre])),
    [clientes.datos],
  );
  const nombreDeEspacio = new Map(espacios.datos.map((e) => [e.id, e.nombre]));

  const salida = useMutacion({
    ejecutar: (visitaId: string) => registrarSalidaDeVisita(visitaId),
    exito: (visita) => `Salida de ${visita.nombre} registrada.`,
  });
  const checkIn = useMutacion({
    ejecutar: (reservaId: string) => checkInDeReserva(reservaId),
    exito: "Check-in registrado.",
  });
  const checkOut = useMutacion({
    ejecutar: (reservaId: string) => checkOutDeReserva(reservaId),
    exito: "Check-out registrado: la sala queda libre.",
  });

  const deLaSede = sede ? visitasDeLaSede(visitas.datos, sede.id, hoy) : [];
  const delDia = sede ? reservasDelDia(reservas.datos, espacios.datos, sede.id, hoy) : [];
  const indicadores = indicadoresDeRecepcion(deLaSede, delDia, hoy, ahora);

  const columnasVisitas: ColumnDef<VisitaDeRecepcion>[] = [
    {
      id: "visitante",
      header: "Visitante",
      accessorFn: (v) => `${v.nombre} ${v.empresa ?? ""}`,
      cell: ({ row }) => (
        <span className="flex min-w-0 flex-col">
          <span className="font-medium">{row.original.nombre}</span>
          {row.original.empresa ? (
            <span className="text-xs text-texto-secundario">{row.original.empresa}</span>
          ) : null}
        </span>
      ),
    },
    { id: "anfitrion", header: "Visita a", accessorFn: (v) => v.anfitrion },
    {
      id: "estancia",
      header: "Estancia",
      accessorFn: (v) => v.llegadaEl,
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {textoDeEstancia(row.original, ahora)}
        </span>
      ),
    },
    {
      id: "salida",
      header: "Salida",
      enableSorting: false,
      cell: ({ row }) =>
        row.original.salidaEl ? (
          <StatusChip tono="neutro" etiqueta="Salió" />
        ) : (
          <SoloConPermiso
            permiso={PERMISO_OPERAR}
            alterno={<StatusChip tono="verde" etiqueta="Dentro" />}
          >
            <Button
              size="sm"
              variant="outline"
              disabled={salida.pendiente}
              onClick={(evento) => {
                evento.stopPropagation();
                void salida.ejecutar(row.original.id);
              }}
            >
              Registrar salida
            </Button>
          </SoloConPermiso>
        ),
    },
    { id: "motivo", header: "Motivo", accessorFn: (v) => v.motivo },
    {
      id: "gafete",
      header: "Gafete",
      accessorFn: (v) => v.gafete ?? "",
      cell: ({ row }) =>
        row.original.gafete ?? <span className="text-texto-terciario">—</span>,
    },
  ];

  const columnasReservas: ColumnDef<ReservaDeSala>[] = [
    {
      id: "hora",
      header: "Hora",
      accessorFn: (r) => r.horaInicio,
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {`${textoDeHora(row.original.horaInicio)}–${textoDeHora(row.original.horaFin)}`}
        </span>
      ),
    },
    {
      id: "sala",
      header: "Sala",
      accessorFn: (r) => nombreDeEspacio.get(r.espacioId) ?? r.espacioId,
    },
    {
      id: "estado",
      header: "Estado",
      accessorFn: (r) => ETIQUETA_ESTADO_DE_RESERVA[r.estado],
      cell: ({ row }) => (
        <StatusChip
          tono={TONO_ESTADO_DE_RESERVA[row.original.estado]}
          etiqueta={ETIQUETA_ESTADO_DE_RESERVA[row.original.estado]}
        />
      ),
    },
    {
      id: "acciones",
      header: "Check-in",
      enableSorting: false,
      cell: ({ row }) => {
        const reserva = row.original;
        if (reserva.estado === "COMPLETADA") {
          return <span className="text-texto-terciario">—</span>;
        }
        return (
          <SoloConPermiso permiso={PERMISO_OPERAR}>
            {reserva.estado === "EN_CURSO" ? (
              <AccionConMotivo
                id={`motivo-check-out-${reserva.id}`}
                texto="Check-out"
                motivo={puedeHacerCheckOut(reserva)}
                pendiente={checkOut.pendiente}
                onClick={() => void checkOut.ejecutar(reserva.id)}
              />
            ) : (
              <AccionConMotivo
                id={`motivo-check-in-${reserva.id}`}
                texto="Check-in"
                motivo={puedeHacerCheckIn(reserva, ahora)}
                pendiente={checkIn.pendiente}
                onClick={() => void checkIn.ejecutar(reserva.id)}
              />
            )}
          </SoloConPermiso>
        );
      },
    },
    {
      id: "cliente",
      header: "Cliente",
      accessorFn: (r) => nombreDeCliente.get(r.clienteId) ?? r.clienteId,
    },
  ];

  return (
    <>
      <PageHeader
        titulo="Recepción y check-in"
        descripcion={`${formatFechaLarga(hoy)}${sede ? ` · ${sede.nombre}` : ""}`}
        acciones={
          sede ? (
            <SoloConPermiso permiso={PERMISO_OPERAR}>
              <Button onClick={() => setRegistrando(true)}>
                <UserPlus aria-hidden />
                Registrar visita
              </Button>
            </SoloConPermiso>
          ) : null
        }
      />
      {error ? (
        <EstadoError
          error={error}
          onReintentar={() =>
            void clienteConsultas.invalidateQueries({ queryKey: [RAIZ_CONSULTAS] })
          }
        />
      ) : cargando ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : !sede ? (
        <EmptyState
          icono={Building2}
          titulo="No hay sedes de espacios en esta sucursal"
          descripcion="Cambia de sucursal para operar la recepción de otra sede."
        />
      ) : (
        <div className="space-y-4">
          {sedes.datos.length > 1 ? (
            <div className="w-full sm:w-72">
              <ListaDesplegable
                id="recepcion-sede"
                etiqueta="Sede"
                opciones={sedes.datos.map((s) => ({ valor: s.id, etiqueta: s.nombre }))}
                valor={sede.id}
                onChange={setSedeElegidaId}
              />
            </div>
          ) : null}
          <KpiRow>
            <KpiCard
              etiqueta="Visitantes dentro"
              valor={formatNumero(indicadores.dentro)}
              tono={indicadores.dentro > 0 ? "alerta" : "neutro"}
            />
            <KpiCard
              etiqueta="Visitas de hoy"
              valor={formatNumero(indicadores.visitasDeHoy)}
            />
            <KpiCard
              etiqueta="Reservas de sala hoy"
              valor={formatNumero(indicadores.reservasDeHoy)}
            />
            <KpiCard
              etiqueta="Check-ins pendientes"
              valor={formatNumero(indicadores.checkInsPendientes)}
              tono={indicadores.checkInsPendientes > 0 ? "alerta" : "positivo"}
            />
          </KpiRow>
          <SectionCard titulo="Visitantes">
            {deLaSede.length === 0 ? (
              <EmptyState
                icono={Users}
                titulo="Sin visitantes hoy"
                descripcion="Registra la llegada de cada visitante para saber quién está dentro."
              />
            ) : (
              <DataTable
                columnas={columnasVisitas}
                datos={deLaSede}
                idDeFila={(v) => v.id}
                ocultarEnMovil={["motivo", "gafete"]}
              />
            )}
          </SectionCard>
          <SectionCard titulo="Reservas de sala de hoy">
            {delDia.length === 0 ? (
              <EmptyState
                icono={CalendarClock}
                titulo="Sin reservas de sala hoy"
                descripcion="Las reservas se hacen desde el plano de disponibilidad o la app del cliente."
              />
            ) : (
              <DataTable
                columnas={columnasReservas}
                datos={delDia}
                idDeFila={(r) => r.id}
                ocultarEnMovil={["cliente"]}
              />
            )}
          </SectionCard>
          <DialogoVisita
            abierto={registrando}
            onAbiertoChange={setRegistrando}
            sedeId={sede.id}
            sedeNombre={sede.nombre}
          />
        </div>
      )}
    </>
  );
}
