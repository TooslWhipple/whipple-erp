import { PantallaContratosMarco } from "@/modulos/obra/contratos-marco/contratos-marco";

export default async function PaginaContratosMarco({
  searchParams,
}: PageProps<"/obra/contratos-marco">) {
  const { id } = await searchParams;
  const contratoInicial = typeof id === "string" ? id : undefined;
  return (
    <PantallaContratosMarco
      key={contratoInicial ?? "lista"}
      contratoInicial={contratoInicial}
    />
  );
}
