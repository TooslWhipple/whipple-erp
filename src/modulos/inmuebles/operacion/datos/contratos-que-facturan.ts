/*
 * Contratos de locales que emiten renta en la demo (decisión 5 del sub-plan
 * 12). Archivo hoja, sin imports: lo leen el servicio de emisión, la pantalla
 * de cobranza de rentas, la prueba de cartera sana de contabilidad y la semilla
 * del portal del cliente (12b) sin arrastrar repositorios.
 *
 * Porqué solo algunos: la primera corrida emite los aniversarios de los últimos
 * 12 días y vence a los 5, así que buena parte nace vencida; facturar una plaza
 * entera rebasa el 20% de vencido de la cartera sana (decisión 28). La lista se
 * fijó midiendo con `cartera-sana.test.ts`: cada contrato tiene su aniversario
 * entre 2 y 10 días antes de hoy en las fechas de siembra de esa prueba y en la
 * de los servicios (2026-12-07), así que la primera corrida lo emite siempre y
 * nunca le carga recargo (el primero cae a los 11 días de emitida).
 *
 * Primera corrida medida (rentas con IVA; vencido sobre la cartera sembrada más
 * lo emitido; sin recargos en ninguna fecha):
 *
 * | Fecha      | suc-001                          | suc-002                          |
 * |------------|----------------------------------|----------------------------------|
 * | 2026-12-02 | 4 rentas, $149,717.72, 16.6%     | 4 rentas, $142,459.60, 6.2%      |
 * | 2026-12-07 | 4 rentas, $149,717.72, 15.1%     | 4 rentas, $142,459.60, 7.7%      |
 * | 2026-12-17 | 4 rentas, $149,717.72, 15.1%     | 4 rentas, $142,459.60, 7.7%      |
 * | 2026-12-30 | 4 rentas, $149,717.72, 15.1%     | 4 rentas, $142,459.60, 7.7%      |
 * | 2027-01-03 | 4 rentas, $138,305.64, 18.3%     | 4 rentas, $130,852.64, 10.5%     |
 *
 * Con las 120 cuentas sembradas, la colección queda en 128 filas tras la
 * primera corrida. Sin las rentas, el vencido sembrado es de 14.5% en suc-001 y
 * de 4.9% en suc-002.
 *
 * Un contrato firmado durante la demo no está en la lista y no factura. Por
 * validar con Allan si deben facturar todos.
 */

/** Por sucursal, los ids de los contratos de local que emiten renta. */
export const CONTRATOS_QUE_FACTURAN: Readonly<Record<string, readonly string[]>> = {
  "suc-001": ["ctr-0009", "ctr-0014", "ctr-0110", "ctr-0118"],
  "suc-002": ["ctr-0128", "ctr-0141", "ctr-0161", "ctr-0210"],
};

/** Si el contrato está en la lista de su sucursal. */
export function contratoFactura(contrato: { id: string; sucursalId: string }): boolean {
  return CONTRATOS_QUE_FACTURAN[contrato.sucursalId]?.includes(contrato.id) ?? false;
}

/**
 * Los contratos que emiten renta a `hoy`: vigentes, en la lista y sin terminar.
 * Es el único filtro: lo usan la emisión, la prueba de cartera sana y la
 * pantalla de cobranza de rentas.
 */
export function contratosQueEmiten<
  T extends { id: string; sucursalId: string; estado: string; fin: string },
>(contratos: readonly T[], hoy: string): T[] {
  return contratos.filter(
    (contrato) =>
      contrato.estado === "VIGENTE" && contratoFactura(contrato) && contrato.fin >= hoy,
  );
}
