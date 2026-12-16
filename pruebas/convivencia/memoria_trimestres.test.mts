// Memoria de convivencia: reparto de partes por trimestres (fechas del panel o, si no, Sep-Dic / Ene-Mar / Abr-Jun)
import assert from 'node:assert/strict';
import { repartirPorTrimestres, iniciosDelCurso } from '../../src/modulos/convivencia/utils/trimestres.ts';

const fechas = ['2026-09-20', '2026-11-30', '2026-12-01', '2026-12-15T10:20:00', '2027-01-07', '2027-01-08', '2027-03-31', '2027-04-05', '2027-06-20'];

// Sin cuadrante: diciembre es del 1er trimestre (antes caía en el 2º)
let r = repartirPorTrimestres(fechas, '2026/2027', []);
assert.deepEqual(r.map((t) => t.count), [4, 3, 2]);
assert.deepEqual(r.map((t) => t.rango), ['Sep - Dic', 'Ene - Mar', 'Abr - Jun']);

// Con las fechas del panel: el 1er trimestre llega hasta el 7 de enero
r = repartirPorTrimestres(fechas, '2026/2027', ['2027-04-05', '2026-09-15', '2027-01-08']);
assert.deepEqual(r.map((t) => t.count), [5, 2, 2]);
assert.deepEqual(r.map((t) => t.rango), ['15/09 - 07/01', '08/01 - 04/04', 'desde 05/04']);

// Fechas de otro curso (memoria de un curso anterior): se ignoran
assert.equal(iniciosDelCurso('2025/2026', ['2026-09-15', '2027-01-08', '2027-04-05']), null);
// Menos de tres fechas: se ignoran
assert.equal(iniciosDelCurso('2026/2027', ['2026-09-15', '2027-01-08']), null);

// Todo junto suma el total de partes
assert.equal(r.reduce((a, t) => a + t.count, 0), fechas.length);
console.log('memoria_trimestres: OK');
