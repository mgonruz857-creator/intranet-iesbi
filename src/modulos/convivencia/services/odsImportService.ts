import * as XLSX from 'xlsx';
import { Alumno, GrupoEducativo, LISTA_GRUPOS_OFICIALES, Profesor, RoleUsuario } from '../types/convivencia';
import { grupoPorTexto } from '../../../nucleo/grupos';

export interface ParseResultAlumno {
  totalProcessed: number;
  nuevos: number;
  actualizados: number;
  errores: string[];
}

export interface AlumnoImportRow {
  nombre: string;
  apellidos: string;
  grupo: GrupoEducativo;
  /** Texto del curso tal como viene en el archivo cuando no es ningún grupo del centro (la importación se detiene). */
  grupoNoReconocido?: string;
  nie?: string;
  telefono_tutor?: string;
  nombre_tutor?: string;
}

export interface ProfesorImportRow {
  nombre: string;
  apellidos: string;
  email: string;
  rol: Profesor['rol'];
  departamento?: string;
  tutor_de_grupo?: GrupoEducativo;
}

/**
 * Normaliza cualquier rol docente a los roles oficiales de la app:
 * - ROLE_CONVIVENCIA_ADMIN (Jefatura, Convivencia, Dirección, Administrador con plenos privilegios)
 * - ROLE_DOCENTE (Profesorado ordinario sin privilegios administrativos)
 */
export function normalizarRolProfesor(rawRol?: string): RoleUsuario {
  if (!rawRol) return 'ROLE_DOCENTE';
  const clean = rawRol.toUpperCase().trim();
  if (
    clean.includes('ADMIN') || 
    clean.includes('CONVIVENCIA') || 
    clean.includes('JEFATURA') || 
    clean.includes('DIRECC') || 
    clean === 'ROLE_CONVIVENCIA_ADMIN'
  ) {
    return 'ROLE_CONVIVENCIA_ADMIN';
  }
  return 'ROLE_DOCENTE';
}

/**
 * Helper para parsear una línea CSV respetando comillas y delimitadores (coma, punto y coma, tabulador)
 */
export function parseCsvLine(line: string, explicitDelimiter?: string): string[] {
  const trimmed = line.trim();
  if (!trimmed) return [];

  let delimiter = explicitDelimiter;
  if (!delimiter) {
    if (trimmed.includes(';') && !trimmed.startsWith('"')) {
      delimiter = ';';
    } else if (trimmed.includes('\t')) {
      delimiter = '\t';
    } else {
      delimiter = ',';
    }
  }

  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < trimmed.length; i++) {
    const char = trimmed[i];
    if (char === '"' || char === "'") {
      inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim().replace(/^["']|["']$/g, ''));
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim().replace(/^["']|["']$/g, ''));
  return result;
}

/**
 * Reconoce el grupo del IES Blas Infante a partir del texto del curso (Séneca, ODS, CSV).
 * Soporta:
 * - Ciclos: 1º FRIO, 1 FRIO, 2º FRIO, 1º CALOR, 2 CALOR; FP Básica: 1º INF, 2 INF, 1º FPB
 * - ESO: 1º ESO A, 1 ESO A, 1ESOA, 1ESO_A, 1º E.S.O. A, hasta 4º ESO D
 * - Bachillerato: 1º BACH A, 1 BACH A, 1BACHA, 1BACH_A, 1º BTO A, hasta 2º BACH D
 * Devuelve null si el texto no es claramente uno de esos grupos (p. ej. un grupo nuevo como «1º ESO E»):
 * así la importación puede avisar en lugar de meter al alumno en otro grupo.
 */
export function reconocerGrupoEducativo(raw: string): GrupoEducativo | null {
  if (!raw || !String(raw).trim()) return null;
  // 1) Nombre, código u otra forma de escribirlo de un grupo del Panel (Panel → Grupos)
  const exacto = grupoPorTexto(raw, true);
  if (exacto) return exacto.codigo;
  // 2) Formas habituales («1 ESO A», «1º BTO B»…), solo si ese grupo existe y está en uso
  const codigo = deducirGrupo(raw);
  return codigo && LISTA_GRUPOS_OFICIALES.some((g) => g.codigo === codigo) ? codigo : null;
}

function deducirGrupo(raw: string): GrupoEducativo | null {

  const clean = String(raw)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ºª°.]/g, '')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '_');
  const nivel = (max: number): string | null => {
    const m = clean.match(/^([1-9])/) || clean.match(/(?:^|_)([1-9])(?:_|$)/);
    return m && Number(m[1]) <= max ? m[1] : null;
  };
  const letra = (): string | null => {
    const m = clean.match(/_?([A-Z])$/);
    return m ? m[1] : null;
  };

  // Ciclos Formativos y FP Básica (sin letra)
  const ciclo = (codigo: string): GrupoEducativo | null => {
    const n = nivel(2);
    return n ? (`${n}_${codigo}` as GrupoEducativo) : null;
  };
  if (clean.includes('FRIO') || clean.includes('FRIG') || clean.includes('CLIMA')) return ciclo('FRIO');
  if (clean.includes('CALOR') || clean.includes('CALEF')) return ciclo('CALOR');
  if (!clean.includes('ESO') && !clean.includes('BACH') && !clean.includes('BTO') &&
      (clean.includes('INF') || clean.includes('FPB') || clean.includes('BASICA'))) return ciclo('INF');

  // E.S.O.
  const eso = clean.match(/^([1-4])_?(?:ESO)?_?([A-Z])$/);
  if (eso) return `${eso[1]}ESO_${eso[2]}` as GrupoEducativo;
  if (clean.includes('ESO')) {
    const n = nivel(4), l = letra();
    return n && l ? (`${n}ESO_${l}` as GrupoEducativo) : null;
  }

  // Bachillerato
  if (clean.includes('BACH') || clean.includes('BTO')) {
    const n = nivel(2), l = letra();
    return n && l ? (`${n}BACH_${l}` as GrupoEducativo) : null;
  }

  return null;
}

export interface RevisionGruposImportacion {
  /** Textos de curso del archivo que no son ningún grupo del centro, con cuántos alumnos y unos ejemplos. */
  desconocidos: { texto: string; alumnos: number; ejemplos: string[] }[];
  /** Grupos del centro que no traen ningún alumno en el archivo (quizá ya no existen este curso). */
  sinAlumnado: GrupoEducativo[];
}

/** Compara los grupos del archivo de alumnado con los del centro, antes de importar. */
export function revisarGruposImportacion(filas: AlumnoImportRow[]): RevisionGruposImportacion {
  const porTexto = new Map<string, { texto: string; alumnos: number; ejemplos: string[] }>();
  const presentes = new Set<string>();
  filas.forEach((f) => {
    if (f.grupoNoReconocido) {
      const clave = f.grupoNoReconocido.trim().toUpperCase();
      const d = porTexto.get(clave) || { texto: f.grupoNoReconocido.trim(), alumnos: 0, ejemplos: [] };
      d.alumnos++;
      if (d.ejemplos.length < 3) d.ejemplos.push(`${f.apellidos}, ${f.nombre}`);
      porTexto.set(clave, d);
    } else {
      presentes.add(f.grupo);
    }
  });
  return {
    desconocidos: [...porTexto.values()].sort((a, b) => a.texto.localeCompare(b.texto, 'es')),
    sinAlumnado: presentes.size ? LISTA_GRUPOS_OFICIALES.map((g) => g.codigo).filter((c) => !presentes.has(c)) : [],
  };
}

/**
 * Como reconocerGrupoEducativo, pero siempre devuelve un grupo (1º ESO A si no lo reconoce).
 * Solo para usos antiguos: la importación de alumnado usa reconocerGrupoEducativo y avisa.
 */
export function normalizarGrupoEducativo(raw: string): GrupoEducativo {
  return reconocerGrupoEducativo(raw) || '1ESO_A';
}

/**
 * Divide una cadena de "Apellidos, Nombre" o "Apellidos Nombre" en sus partes constituyentes.
 * Admite comas divisorias (formato estándar Séneca: "GARCÍA LÓPEZ, MANUEL")
 * o sin coma buscando el nombre al final.
 */
export function separarApellidosYNombre(cadena: string): { apellidos: string; nombre: string } {
  const text = (cadena || '').trim();
  if (!text) return { apellidos: '', nombre: '' };

  if (text.includes(',')) {
    const parts = text.split(',');
    const apellidos = parts[0].trim();
    const nombre = parts.slice(1).join(',').trim();
    return { apellidos, nombre };
  }

  // Si no hay coma, intentamos asumir que las últimas 1 o 2 palabras son el nombre
  // Ejemplo: "García López Manuel" -> Apellidos: García López, Nombre: Manuel
  const words = text.split(/\s+/);
  if (words.length === 1) {
    return { apellidos: words[0], nombre: '' };
  }
  if (words.length === 2) {
    return { apellidos: words[0], nombre: words[1] };
  }
  if (words.length === 3) {
    // Apellido1 Apellido2 Nombre
    return { apellidos: `${words[0]} ${words[1]}`, nombre: words[2] };
  }
  // 4 o más palabras: primeros 2 apellidos, resto nombre
  return {
    apellidos: `${words[0]} ${words[1]}`,
    nombre: words.slice(2).join(' ')
  };
}

/**
 * Lee un archivo binario ODS (OpenDocument Spreadsheet) o XLSX o ArrayBuffer
 * y extrae las filas de alumnos soportando las 2 columnas: "Apellidos y Nombre" y "Curso"
 * o formatos extendidos.
 */
export function parsearArchivoODSoExcel(arrayBuffer: ArrayBuffer): {
  filas: AlumnoImportRow[];
  errores: string[];
} {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('El archivo no contiene ninguna hoja de cálculo.');
  }

  const worksheet = workbook.Sheets[sheetName];
  // Leer como matriz de celdas
  const rawData: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  
  if (!rawData || rawData.length === 0) {
    throw new Error('La hoja de cálculo está vacía.');
  }

  const filas: AlumnoImportRow[] = [];
  const errores: string[] = [];

  // Detectar cabecera o empezar desde fila 0 si los datos arrancan de inmediato
  let startRow = 0;
  let colApellidosNombre = -1;
  let colCurso = -1;
  let colApellidos = -1;
  let colNombre = -1;
  let colNie = -1;

  // Analizar la primera o segunda fila buscando cabeceras
  for (let r = 0; r < Math.min(5, rawData.length); r++) {
    const row = rawData[r].map(c => String(c).trim().toLowerCase());
    const hasHeaderWords = row.some(cell => 
      cell.includes('apellido') || 
      cell.includes('nombre') || 
      cell.includes('alumno') || 
      cell.includes('curso') || 
      cell.includes('grupo') ||
      cell.includes('nie')
    );

    if (hasHeaderWords) {
      startRow = r + 1;
      row.forEach((cell, idx) => {
        if ((cell.includes('apellido') && cell.includes('nombre')) || cell.includes('alumno') || cell === 'apellidos y nombre' || cell === 'apellidos, nombre') {
          colApellidosNombre = idx;
        } else if (cell.includes('apellido')) {
          colApellidos = idx;
        } else if (cell.includes('nombre')) {
          colNombre = idx;
        } else if (cell.includes('curso') || cell.includes('grupo') || cell.includes('unidad')) {
          colCurso = idx;
        } else if (cell.includes('nie') || cell.includes('id') || cell.includes('pasaporte')) {
          colNie = idx;
        }
      });
      break;
    }
  }

  // Si no se detectó cabecera explícita, asumimos el formato estándar solicitado:
  // Columna 0: "Apellidos y Nombre"
  // Columna 1: "Curso / Grupo"
  if (colApellidosNombre === -1 && colApellidos === -1 && colNombre === -1) {
    colApellidosNombre = 0;
    colCurso = 1;
    // Si la primera fila parece contener un título ("Apellidos...", "Curso..."), saltarla
    const firstCell = String(rawData[0][0] || '').toLowerCase();
    if (firstCell.includes('apellido') || firstCell.includes('alumno') || firstCell.includes('nombre')) {
      startRow = 1;
    } else {
      startRow = 0;
    }
  }

  for (let r = startRow; r < rawData.length; r++) {
    const row = rawData[r];
    if (!row || row.length === 0) continue;

    let nombre = '';
    let apellidos = '';
    let cursoRaw = '';
    let nie = '';

    if (colApellidosNombre !== -1) {
      const combined = String(row[colApellidosNombre] || '').trim();
      if (!combined) continue;
      const parsed = separarApellidosYNombre(combined);
      apellidos = parsed.apellidos;
      nombre = parsed.nombre;
    } else if (colApellidos !== -1 && colNombre !== -1) {
      apellidos = String(row[colApellidos] || '').trim();
      nombre = String(row[colNombre] || '').trim();
    }

    if (colCurso !== -1) {
      cursoRaw = String(row[colCurso] || '').trim();
    }
    if (colNie !== -1) {
      nie = String(row[colNie] || '').trim();
    }

    if (!apellidos && !nombre) {
      continue; // Fila vacía
    }

    if (!apellidos) {
      errores.push(`Fila ${r + 1}: No se pudo determinar el apellido del alumno.`);
      continue;
    }

    const grupo = reconocerGrupoEducativo(cursoRaw);

    filas.push({
      nombre: nombre || 'Sin nombre',
      apellidos,
      grupo: grupo || '1ESO_A',
      ...(grupo ? {} : { grupoNoReconocido: cursoRaw || '(vacío)' }),
      nie: nie || undefined,
    });
  }

  return { filas, errores };
}

/**
 * Parsea texto o CSV con la estructura oficial:
 * "Apellidos (coma) Nombre", "Correo Corporativo" y "Rol"
 */
export function parsearTextoOcsvProfesores(csvText: string): {
  filas: ProfesorImportRow[];
  errores: string[];
} {
  const lines = (csvText || '').split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length === 0) {
    return { filas: [], errores: ['El contenido está vacío.'] };
  }

  const filas: ProfesorImportRow[] = [];
  const errores: string[] = [];

  let startIdx = 0;
  const firstLineLower = lines[0].toLowerCase();
  if (
    firstLineLower.includes('apellido') ||
    firstLineLower.includes('nombre') ||
    firstLineLower.includes('email') ||
    firstLineLower.includes('correo') ||
    firstLineLower.includes('rol')
  ) {
    startIdx = 1;
  }

  for (let i = startIdx; i < lines.length; i++) {
    const rawLine = lines[i];
    if (!rawLine) continue;

    const parts = parseCsvLine(rawLine);
    let apellidosYNombre = '';
    let email = '';
    let rawRol = '';

    if (parts.length === 3) {
      // Formato estándar solicitado: [ "Apellidos, Nombre", "email@...", "Rol" ]
      apellidosYNombre = parts[0];
      email = parts[1];
      rawRol = parts[2];
    } else if (parts.length === 4 && parts[2].includes('@')) {
      // Formato sin comillas separado por comas: [ "Apellidos", "Nombre", "email@...", "Rol" ]
      apellidosYNombre = `${parts[0]}, ${parts[1]}`;
      email = parts[2];
      rawRol = parts[3];
    } else if (parts.length >= 5 && (parts[0].includes('@') || parts[1].includes('@'))) {
      // Compatibilidad con CSV antiguo [ EMAIL, NOMBRE, APELLIDOS, DPTO, ROL, TUTOR ]
      if (parts[0].includes('@')) {
        email = parts[0];
        apellidosYNombre = `${parts[2]}, ${parts[1]}`;
        rawRol = parts[4] || parts[3] || 'Docente';
      } else {
        email = parts[1];
        apellidosYNombre = parts[0];
        rawRol = parts[3] || parts[2] || 'Docente';
      }
    } else if (parts.length >= 2) {
      // 2 columnas: [ "Apellidos, Nombre", "email@..." ]
      apellidosYNombre = parts[0];
      email = parts[1];
      rawRol = parts[2] || 'Docente';
    } else {
      errores.push(`Línea ${i + 1}: Formato no reconocido. Se espera: Apellidos, Nombre | Correo Corporativo | Rol`);
      continue;
    }

    const emailClean = email.trim().toLowerCase();
    if (!emailClean || !emailClean.includes('@')) {
      errores.push(`Línea ${i + 1}: Correo corporativo inválido ("${email}").`);
      continue;
    }

    const parsedNames = separarApellidosYNombre(apellidosYNombre);
    if (!parsedNames.apellidos) {
      errores.push(`Línea ${i + 1}: No se pudo determinar el apellido del docente en "${apellidosYNombre}".`);
      continue;
    }

    const rol = normalizarRolProfesor(rawRol);

    filas.push({
      nombre: parsedNames.nombre || 'Docente',
      apellidos: parsedNames.apellidos,
      email: emailClean,
      rol,
      departamento: rol === 'ROLE_CONVIVENCIA_ADMIN' ? 'Equipo de Convivencia / Jefatura' : 'Claustro Docente',
    });
  }

  return { filas, errores };
}

/**
 * Lee un archivo ODS / Excel de Claustro de Profesores con estructura:
 * Columna 1: Apellidos (coma) Nombre
 * Columna 2: Correo Corporativo
 * Columna 3: Rol
 */
export function parsearProfesoresODSoExcel(arrayBuffer: ArrayBuffer): {
  filas: ProfesorImportRow[];
  errores: string[];
} {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('El archivo no contiene ninguna hoja de cálculo.');
  }

  const worksheet = workbook.Sheets[sheetName];
  const rawData: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

  if (!rawData || rawData.length === 0) {
    throw new Error('La hoja de cálculo de profesores está vacía.');
  }

  const filas: ProfesorImportRow[] = [];
  const errores: string[] = [];

  let startRow = 0;
  let colApellidosNombre = -1;
  let colApellidos = -1;
  let colNombre = -1;
  let colEmail = -1;
  let colRol = -1;

  for (let r = 0; r < Math.min(5, rawData.length); r++) {
    const row = rawData[r].map(c => String(c).trim().toLowerCase());
    const hasHeader = row.some(cell =>
      cell.includes('apellido') ||
      cell.includes('profesor') ||
      cell.includes('docente') ||
      cell.includes('email') ||
      cell.includes('correo') ||
      cell.includes('rol')
    );

    if (hasHeader) {
      startRow = r + 1;
      row.forEach((cell, idx) => {
        if ((cell.includes('apellido') && cell.includes('nombre')) || cell.includes('profesor') || cell.includes('docente')) {
          colApellidosNombre = idx;
        } else if (cell.includes('apellido')) {
          colApellidos = idx;
        } else if (cell.includes('nombre')) {
          colNombre = idx;
        } else if (cell.includes('email') || cell.includes('correo')) {
          colEmail = idx;
        } else if (cell.includes('rol') || cell.includes('perfil') || cell.includes('cargo')) {
          colRol = idx;
        }
      });
      break;
    }
  }

  // Si no se encontraron cabeceras explícitas, asumir:
  // Col 0: Apellidos, Nombre
  // Col 1: Correo Corporativo
  // Col 2: Rol
  if (colApellidosNombre === -1 && colApellidos === -1 && colEmail === -1) {
    colApellidosNombre = 0;
    colEmail = 1;
    colRol = 2;
    const firstCell = String(rawData[0][0] || '').toLowerCase();
    if (firstCell.includes('apellido') || firstCell.includes('profesor') || firstCell.includes('docente')) {
      startRow = 1;
    }
  }

  for (let r = startRow; r < rawData.length; r++) {
    const row = rawData[r];
    if (!row || row.length === 0) continue;

    let apellidos = '';
    let nombre = '';
    let email = '';
    let rawRol = '';

    if (colApellidosNombre !== -1) {
      const combined = String(row[colApellidosNombre] || '').trim();
      if (!combined) continue;
      const parsed = separarApellidosYNombre(combined);
      apellidos = parsed.apellidos;
      nombre = parsed.nombre;
    } else if (colApellidos !== -1) {
      apellidos = String(row[colApellidos] || '').trim();
      nombre = colNombre !== -1 ? String(row[colNombre] || '').trim() : '';
    }

    if (colEmail !== -1) {
      email = String(row[colEmail] || '').trim().toLowerCase();
    } else if (row.length > 1) {
      email = String(row[1] || '').trim().toLowerCase();
    }

    if (colRol !== -1) {
      rawRol = String(row[colRol] || '').trim();
    } else if (row.length > 2) {
      rawRol = String(row[2] || '').trim();
    }

    if (!apellidos && !nombre && !email) {
      continue;
    }

    if (!email || !email.includes('@')) {
      errores.push(`Fila ${r + 1}: Correo corporativo inválido ("${email || 'vacío'}").`);
      continue;
    }

    if (!apellidos) {
      errores.push(`Fila ${r + 1}: Falta indicar apellidos del docente.`);
      continue;
    }

    const rol = normalizarRolProfesor(rawRol);

    filas.push({
      nombre: nombre || 'Docente',
      apellidos,
      email,
      rol,
      departamento: rol === 'ROLE_CONVIVENCIA_ADMIN' ? 'Equipo de Convivencia / Jefatura' : 'Claustro Docente',
    });
  }

  return { filas, errores };
}
