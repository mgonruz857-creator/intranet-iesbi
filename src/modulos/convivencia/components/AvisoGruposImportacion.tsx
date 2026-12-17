import { AlertTriangle, Info } from 'lucide-react';
import { LISTA_GRUPOS_OFICIALES } from '../types/convivencia';
import type { RevisionGruposImportacion } from '../services/odsImportService';
import { etiquetaDeGrupo } from '../../../nucleo/grupos';

const etiqueta = (c: string) => etiquetaDeGrupo(c);

/**
 * Avisos de la importación de alumnado sobre los grupos (17/12/2026, petición de Miguel Ángel):
 * cursos del archivo que no son ningún grupo del centro (la importación se detiene) y grupos del centro sin alumnado.
 */
export default function AvisoGruposImportacion({ revision }: { revision: RevisionGruposImportacion }) {
  const { desconocidos, sinAlumnado } = revision;
  if (!desconocidos.length && !sinAlumnado.length) return null;
  return (
    <div className="space-y-3">
      {desconocidos.length > 0 && (
        <div role="alert" className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 text-xs text-rose-950 space-y-2">
          <p className="font-bold flex items-center gap-2 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {desconocidos.length === 1 ? 'Hay un curso que no es ningún grupo del centro' : `Hay ${desconocidos.length} cursos que no son ningún grupo del centro`}
          </p>
          <ul className="space-y-1 pl-6 list-disc">
            {desconocidos.map((d) => (
              <li key={d.texto}>
                <strong>«{d.texto}»</strong>: {d.alumnos} {d.alumnos === 1 ? 'alumno' : 'alumnos'} (por ejemplo, {d.ejemplos.join('; ')})
              </li>
            ))}
          </ul>
          <p>
            <strong>No se puede importar hasta resolverlo.</strong> Si es una errata, corrija el curso en el archivo y vuelva a
            subirlo. Si es un grupo nuevo del centro (por ejemplo, un 1º ESO E o un ciclo nuevo), hay que añadirlo antes a la
            intranet: es un cambio del programa que debe pedir a la persona responsable de la intranet.
          </p>
        </div>
      )}
      {sinAlumnado.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-2">
          <p className="font-bold flex items-center gap-2 text-sm">
            <Info className="w-4 h-4 shrink-0" />
            {sinAlumnado.length === 1 ? 'Un grupo del centro no trae alumnado en el archivo' : `${sinAlumnado.length} grupos del centro no traen alumnado en el archivo`}
          </p>
          <p className="font-semibold">{sinAlumnado.map(etiqueta).join(' · ')}</p>
          <p>
            Compruebe si ya no existen este curso o si faltan en el archivo. Si faltan, no importe: pida el listado completo.
            Si ya no existen, puede importar (a su alumnado se le propone la baja abajo); esos grupos seguirán apareciendo
            vacíos en las listas hasta que se quiten del programa (pídalo a la persona responsable de la intranet).
          </p>
        </div>
      )}
    </div>
  );
}
