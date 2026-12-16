import { PantallaPolizasPorConfirmar } from "@/modulos/contabilidad/por-confirmar/por-confirmar";

export default async function PaginaPolizasPorConfirmar({
  searchParams,
}: PageProps<"/contabilidad/polizas-por-confirmar">) {
  const { id } = await searchParams;
  return (
    <PantallaPolizasPorConfirmar idInicial={typeof id === "string" ? id : undefined} />
  );
}
