/**
 * Aula PAC por sanción (05/12/2026): el profesorado de guardia confirma en cada hora si el alumnado
 * sancionado al aula PAC está cumpliendo la sanción. Lo guarda el servidor (acción asistenciaAulaPAC).
 */
import { llamarApi } from './apiService';
import { AuthService } from './authService';
import { StorageService } from './storageService';
import { AsistenciaAulaPAC } from '../types/convivencia';

export const HORAS_AULA_PAC: { clave: string; etiqueta: string; inicio: string; fin: string }[] = [
  { clave: '1', etiqueta: '1ª', inicio: '08:30', fin: '09:30' },
  { clave: '2', etiqueta: '2ª', inicio: '09:30', fin: '10:30' },
  { clave: '3', etiqueta: '3ª', inicio: '10:30', fin: '11:30' },
  { clave: '4', etiqueta: '4ª', inicio: '12:00', fin: '13:00' },
  { clave: '5', etiqueta: '5ª', inicio: '13:00', fin: '14:00' },
  { clave: '6', etiqueta: '6ª', inicio: '14:00', fin: '15:00' },
];

/** Hora lectiva en curso ('1'..'6') o null (antes, en el recreo o después). */
export function horaActualAulaPAC(ahora = new Date()): string | null {
  const hhmm = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
  return HORAS_AULA_PAC.find((h) => h.inicio <= hhmm && hhmm < h.fin)?.clave || null;
}

export const claveAsistencia = (dia: string, hora: string) => `${dia}|${hora}`;

/** presente: true (está), false (no está) o null (deshacer). */
export async function confirmarAsistenciaPAC(
  idExpediente: string,
  hora: string,
  presente: boolean | null,
  fecha?: string
): Promise<{ ok: boolean; error?: string }> {
  const r = await llamarApi('asistenciaAulaPAC', { token: AuthService.getToken(), id_expediente: idExpediente, hora, presente, fecha }, 30000);
  if (!r || !r.ok) return { ok: false, error: (r as any)?.error || 'No se pudo guardar. Compruebe la conexión e inténtelo de nuevo.' };
  const todo = { ...StorageService.getAsistenciaAulaPAC() };
  todo[idExpediente] = ((r as any).asistencia || {}) as AsistenciaAulaPAC;
  StorageService.saveAsistenciaAulaPAC(todo);
  return { ok: true };
}
