import { aplicarGruposCentro } from '../../../nucleo/grupos';
import { aplicarNormasCentro } from '../../../nucleo/jornada';

/**
 * Datos que el servidor envía junto con el inicio de sesión. La primera descarga los usa
 * directamente en lugar de hacer otra petición (ahorra un viaje al servidor). Solo se usan una vez.
 */
let pendientes: any = null;

export function guardarDatosIniciales(datos: any): void {
  pendientes = datos && typeof datos === 'object' ? datos : null;
  // Los grupos del centro (Panel → Grupos) se ponen en uso ya al entrar, para todos los módulos
  if (pendientes && 'grupos_centro' in pendientes) aplicarGruposCentro(pendientes.grupos_centro);
  if (pendientes && 'normas_centro' in pendientes) aplicarNormasCentro(pendientes.normas_centro);
}

export function tomarDatosIniciales(): any {
  const d = pendientes;
  pendientes = null;
  return d;
}
