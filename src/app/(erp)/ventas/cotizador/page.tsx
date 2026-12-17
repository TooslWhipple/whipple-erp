import { PantallaCotizador } from "@/modulos/ventas/cotizador/cotizador";

export default async function PaginaCotizador({
  searchParams,
}: PageProps<"/ventas/cotizador">) {
  const { id } = await searchParams;
  const cotizacionId = typeof id === "string" ? id : undefined;
  return <PantallaCotizador key={cotizacionId ?? "nueva"} cotizacionId={cotizacionId} />;
}
