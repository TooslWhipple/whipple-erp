/** RFC de persona moral (12) o física (13): 3 o 4 letras, fecha AAMMDD y homoclave. */
const PATRON_RFC = /^([A-ZÑ&]{3,4})(\d{2})(\d{2})(\d{2})([A-Z0-9]{3})$/;

/** Mayúsculas y sin espacios ni guiones. */
export function normalizarRfc(rfc: string): string {
  return rfc.toUpperCase().replace(/[\s-]/g, "");
}

/** `true` si tiene la forma de un RFC y su fecha es válida. */
export function esRfcValido(rfc: string): boolean {
  const coincidencia = PATRON_RFC.exec(normalizarRfc(rfc));
  if (!coincidencia) {
    return false;
  }
  const mes = Number(coincidencia[3]);
  const dia = Number(coincidencia[4]);
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31;
}

/** Persona moral con 12 caracteres; física con 13. */
export function tipoPersonaDeRfc(rfc: string): "FISICA" | "MORAL" {
  return normalizarRfc(rfc).length === 12 ? "MORAL" : "FISICA";
}
