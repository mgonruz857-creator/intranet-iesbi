/**
 * Excel FICTICIO con el mismo formato que el cuadrante de guardias de Dirección («EQUIPOS DE GUARDIA TODO EL CURSO»):
 * una hoja por trimestre, cabecera HORA | LUNES … VIERNES, la hora en la columna A («1 (8:30-9:30)») y una fila por
 * docente de guardia; «(PAC)» en azul junto al nombre (solo en el 1er trimestre) y en rojo las guardias que se pierden.
 *
 *   npx tsx pruebas/cuadrante_ficticio.mts salida.xlsx
 *
 * Con los docentes del centro ficticio del servidor local (pruebas/usuarios/centro.mts), para probarlo en pantalla:
 * diminutivos («Javi»), una errata («Veteranna»), un nombre que no es de nadie y una celda con dos nombres.
 */
import * as XLSXns from 'xlsx';

const XLSX = ((XLSXns as any).CFB ? XLSXns : (XLSXns as any).default) as typeof XLSXns;

/** Celda: texto, o { t, rojo, pac }; varias líneas con '\n'. */
export type Celda = string | { t: string; rojo?: boolean; pac?: boolean; rojoParcial?: boolean };
/** Una hoja: por cada hora (1-6), filas de 5 celdas (lunes a viernes). */
export interface HojaFicticia { nombre: string; horas: Record<number, Celda[][]>; leyendaEnA?: boolean }

const FRANJA: Record<number, string> = { 1: '1 (8:30-9:30)', 2: '2 (9:30-10:30)', 3: '3 (10:30-11:30)', 4: '4 (12:00-13:00)', 5: '5 (13:00-14:00)', 6: '6 (14:00-15:00)' };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const col = (n: number) => String.fromCharCode(64 + n);

export function crearCuadranteXlsx(hojas: HojaFicticia[]): Uint8Array {
  const compartidos: string[] = [];
  const si = (xml: string) => { compartidos.push(xml); return compartidos.length - 1; };
  const t = (s: string) => `<t xml:space="preserve">${esc(s)}</t>`;
  const run = (s: string, color: string) => `<r><rPr><rFont val="Arial"/><color ${color}/></rPr>${t(s)}</r>`;
  const hojasXml = hojas.map((h) => {
    const filas: string[] = [];
    let n = 1;
    const fila = (celdas: string[]) => { filas.push(`<row r="${n}">${celdas.join('')}</row>`); n++; };
    const texto = (c: number, s: string, estilo = 0) => `<c r="${col(c)}${n}" s="${estilo}" t="s"><v>${si(t(s))}</v></c>`;
    fila([texto(1, 'HORA', 2), ...['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES'].map((d, i) => texto(i + 2, d, 2))]);
    for (let hora = 1; hora <= 6; hora++) {
      (h.horas[hora] || []).forEach((celdas, k) => {
        const cs: string[] = [];
        if (k === 0) cs.push(texto(1, FRANJA[hora]));
        celdas.forEach((c, i) => {
          if (!c) return;
          const o = typeof c === 'string' ? { t: c } : c;
          const ref = `${col(i + 2)}${n}`;
          if (o.pac) {
            // Como en el Excel real: nombre en el color del tema y «(PAC)» en azul, en trozos de texto con formato
            cs.push(`<c r="${ref}" s="${o.rojo ? 1 : 0}" t="s"><v>${si(run(o.t + ' ', 'theme="1"') + run('(PAC)', 'rgb="FF0000FF"'))}</v></c>`);
          } else if (o.rojoParcial) {
            // Dos nombres en la celda, el segundo en rojo
            const [a, b] = o.t.split('\n');
            cs.push(`<c r="${ref}" s="0" t="s"><v>${si(run(a + '\n', 'rgb="FF000000"') + run(b, 'rgb="FFFF0000"'))}</v></c>`);
          } else {
            cs.push(`<c r="${ref}" s="${o.rojo ? 1 : 0}" t="s"><v>${si(t(o.t))}</v></c>`);
          }
        });
        fila(cs);
      });
    }
    n++;
    const leyenda = 'En rojo, la guardia que perderían este trimestre por estar de recreo';
    fila([h.leyendaEnA ? texto(1, leyenda, 1) : texto(8, leyenda, 1)]);
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${filas.join('')}</sheetData></worksheet>`;
  });

  const zip = XLSX.CFB.utils.cfb_new({ fileType: 'zip' } as any);
  const poner = (ruta: string, xml: string) => XLSX.CFB.utils.cfb_add(zip, ruta, new TextEncoder().encode(xml) as any);
  poner('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`);
  poner('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  poner('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${hojas.map((h, i) => `<sheet state="visible" name="${esc(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 10}"/>`).join('')}</sheets></workbook>`);
  poner('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>${hojas.map((_, i) => `<Relationship Id="rId${i + 10}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`);
  poner('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="10.0"/><color rgb="FF000000"/><name val="Arial"/></font><font><color rgb="FFFF0000"/><name val="Arial"/></font><font><b/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellXfs count="3"><xf borderId="0" fillId="0" fontId="0" numFmtId="0" xfId="0"/><xf borderId="0" fillId="0" fontId="1" numFmtId="0" xfId="0" applyFont="1"/><xf borderId="0" fillId="0" fontId="2" numFmtId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`);
  poner('xl/sharedStrings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${compartidos.length}" uniqueCount="${compartidos.length}">${compartidos.map((x) => `<si>${x}</si>`).join('')}</sst>`);
  hojasXml.forEach((x, i) => poner(`xl/worksheets/sheet${i + 1}.xml`, x));
  // Quitar la entrada interna que añade la librería
  try { XLSX.CFB.utils.cfb_del(zip, '\u0001Sh33tJ5'); } catch { /* no está */ }
  return XLSX.CFB.write(zip, { fileType: 'zip', type: 'buffer' } as any) as Uint8Array;
}

/** Cuadrante ficticio con los docentes del centro ficticio del servidor local (para probar en pantalla). */
export function cuadranteCentroFicticio(): HojaFicticia[] {
  const P = (t: string) => ({ t, pac: true });
  const R = (t: string) => ({ t, rojo: true });
  const t1: HojaFicticia = { nombre: 'Guardias 1er trim', leyendaEnA: true, horas: {
    1: [['Javi Joven', P('Carmen Veterana'), 'Elena Titular', 'Javi Joven', 'Lucía Tutora'], ['Antonio Guardia', 'Rosa Jefatura', P('Antonio Guardia'), 'Carmen Veterana', P('Rosa Jefatura')]],
    2: [[P('Elena Titular'), 'Javi Joven', 'Lucía Tutora', R('Antonio Guardia'), 'Carmen Veterana'], ['Rosa Jefatura', R('Lucía Tutora'), 'Carmen Veteranna', 'Elena Titular', 'Javi Joven']],
    3: [['Carmen Veterana', 'Antonio Guardia', R('Javi Joven'), P('Lucía Tutora'), 'Elena Titular']],
    4: [['Lucía Tutora', 'Elena Titular', 'Rosa Jefatura', 'Antonio Guardia', R('Carmen Veterana')], [P('Javi Joven'), 'Carmen Veterana', 'Antonio Guardia', 'Rosa Jefatura', 'Lucía Tutora']],
    5: [['Antonio Guardia', P('Javi Joven'), 'Carmen Veterana', 'Lucía Tutora', 'Rosa Jefatura']],
    6: [['Elena Titular', 'Lucía Tutora', 'Javi Joven', R('Rosa Jefatura'), 'Antonio Guardia'], ['Pablo Desconocido', '', { t: 'Rosa Jefatura\nCarmen Veterana', rojoParcial: true }, '', '']],
  } };
  // 2º y 3º: mismos docentes sin marcar PAC (son los mismos), y otras guardias en rojo
  const sinPac = (h: HojaFicticia, nombre: string, rojas: string[]): HojaFicticia => ({ nombre, horas: Object.fromEntries(Object.entries(h.horas).map(([k, filas]) =>
    [k, filas.map((f, i) => f.map((c, d) => {
      const t = typeof c === 'string' ? c : c.t;
      return rojas.includes(`${k}|${i}|${d}`) ? { t, rojo: true } : t;
    }))])) });
  return [t1, sinPac(t1, 'Guardias 2o trim', ['1|0|0', '5|0|3']), sinPac(t1, 'Guardias 3er trim', ['6|0|1'])];
}

if (process.argv[1] && /cuadrante_ficticio\.mts$/.test(process.argv[1]) && process.argv[2]) {
  const { writeFileSync } = await import('fs');
  writeFileSync(process.argv[2], crearCuadranteXlsx(cuadranteCentroFicticio()));
  console.log('Escrito ' + process.argv[2]);
}
