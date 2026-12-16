import { PantallaCotizaciones } from "@/modulos/ventas/cotizaciones/cotizaciones";

export default async function PaginaCotizaciones({
  searchParams,
}: PageProps<"/ventas/cotizaciones">) {
  const { cliente } = await searchParams;
  const clienteInicial = typeof cliente === "string" ? cliente : undefined;
  return (
    <PantallaCotizaciones
      key={clienteInicial ?? "lista"}
      clienteInicial={clienteInicial}
    />
  );
}
