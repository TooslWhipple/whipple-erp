import { PantallaOrdenes } from "@/modulos/mantenimiento/ordenes/ordenes";

export default async function PaginaOrdenesDeMantenimiento({
  searchParams,
}: PageProps<"/mantenimiento/ordenes">) {
  const { id } = await searchParams;
  return <PantallaOrdenes idInicial={typeof id === "string" ? id : undefined} />;
}
