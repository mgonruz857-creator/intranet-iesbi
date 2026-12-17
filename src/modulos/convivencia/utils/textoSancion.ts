/** Textos del parte de sanción (sin dependencias de PDF ni imágenes, para poder probarlos). */
import { Alumno, ExpedienteSancion, LISTA_GRUPOS_OFICIALES } from '../types/convivencia';
import { MODALIDADES_SANCION, tramosDeExpediente } from '../data/sancionesArt37';
import { etiquetaDeGrupo } from '../../../nucleo/grupos';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** '2026-10-08' -> '8 de octubre de 2026' */
export function fechaLarga(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return iso || '';
  return `${parseInt(m[3], 10)} de ${MESES[parseInt(m[2], 10) - 1]} de ${m[1]}`;
}

export function etiquetaGrupo(codigo: string): string {
  return etiquetaDeGrupo(codigo);
}

/** Texto de la sanción impuesta, tal como aparece en el parte. */
export function textoSancion(exp: ExpedienteSancion, alumno: Alumno): string {
  const nombre = `${alumno.nombre} ${alumno.apellidos}`.trim();
  const acude = (exp.dias_acude || '').trim();
  const textoModalidad = (m: string) => MODALIDADES_SANCION.find((x) => x.valor === m)?.textoParte || '';
  const periodo = (desde: string, hasta: string) =>
    desde === hasta ? `el ${fechaLarga(desde)}` : `desde el ${fechaLarga(desde)} hasta el ${fechaLarga(hasta)}`;
  const tramos = tramosDeExpediente(exp);
  if (tramos.length <= 1) {
    const t = tramos[0] || { desde: exp.fecha_desde, hasta: exp.fecha_hasta, modalidad: exp.modalidad };
    return (
      `El/La alumno/a ${nombre} ${periodo(t.desde, t.hasta)}` +
      (acude ? `, acudiendo al centro el ${acude}` : '') +
      `, ${textoModalidad(t.modalidad)}.`
    );
  }
  // Varios tramos (fechas discontinuas o sanción mixta): uno detrás de otro
  const partes = tramos.map((t) => `${periodo(t.desde, t.hasta)} ${textoModalidad(t.modalidad)}`);
  const lista = partes.length === 2 ? `${partes[0]} y ${partes[1]}` : `${partes.slice(0, -1).join('; ')} y ${partes[partes.length - 1]}`;
  return `El/La alumno/a ${nombre} ${lista}` + (acude ? `, acudiendo al centro el ${acude}` : '') + '.';
}

