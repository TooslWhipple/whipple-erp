import { PantallaLicitacionesDeVenta } from "@/modulos/obra/licitaciones-de-venta/licitaciones-de-venta";

export default async function PaginaLicitacionesDeVenta({
  searchParams,
}: PageProps<"/obra/licitaciones-de-venta">) {
  const { id } = await searchParams;
  const licitacionInicial = typeof id === "string" ? id : undefined;
  return (
    <PantallaLicitacionesDeVenta
      key={licitacionInicial ?? "lista"}
      licitacionInicial={licitacionInicial}
    />
  );
}
