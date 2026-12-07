import type { ColumnDef } from "@tanstack/react-table";
import { describe, expect, it } from "vitest";

import { filasACsv } from "./tabla-csv";

interface Cliente {
  id: string;
  nombre: string;
  saldo: number;
}

const filas: Cliente[] = [
  { id: "cli-0001", nombre: 'Constructora "Norte", S.A.', saldo: 1500.5 },
  { id: "cli-0002", nombre: "Obras del Bajío", saldo: 0 },
];

describe("filasACsv", () => {
  it("usa etiquetaCsv como encabezado y toma valorCsv cuando existe", () => {
    const columnas: ColumnDef<Cliente>[] = [
      { accessorKey: "nombre", header: "Cliente" },
      {
        id: "saldo",
        header: () => "Saldo",
        meta: { etiquetaCsv: "Saldo (MXN)", valorCsv: (fila) => fila.saldo * 1 },
      },
    ];
    expect(filasACsv(columnas, filas)).toBe(
      'Cliente,Saldo (MXN)\r\n"Constructora ""Norte"", S.A.",1500.5\r\nObras del Bajío,0',
    );
  });

  it("omite las columnas sin valor exportable", () => {
    const columnas: ColumnDef<Cliente>[] = [
      { accessorKey: "id", header: "Id" },
      { id: "acciones", header: "", cell: () => null },
    ];
    expect(filasACsv(columnas, filas)).toBe("Id\r\ncli-0001\r\ncli-0002");
  });

  it("valorCsv recibe también el valor del accessor", () => {
    const columnas: ColumnDef<Cliente>[] = [
      {
        accessorKey: "saldo",
        header: "Saldo",
        meta: {
          valorCsv: (_fila, valor) => (typeof valor === "number" ? valor * 100 : ""),
        },
      },
    ];
    expect(filasACsv(columnas, [filas[0]])).toBe("Saldo\r\n150050");
  });

  it("acepta accessorFn", () => {
    const columnas: ColumnDef<Cliente>[] = [
      {
        id: "mayusculas",
        header: "Nombre",
        accessorFn: (fila) => fila.nombre.toUpperCase(),
      },
    ];
    expect(filasACsv(columnas, [filas[1]])).toBe("Nombre\r\nOBRAS DEL BAJÍO");
  });
});
