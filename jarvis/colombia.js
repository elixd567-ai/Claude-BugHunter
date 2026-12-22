// Datos de Colombia y Barranquilla que se calculan aqui, sin internet.
const DAY = 864e5, utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const key = d => d.toISOString().slice(0, 10);
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return utc(y, Math.floor(n / 31), n % 31 + 1);
}
export function holidays(y) { // Ley 51 de 1983: varios pasan al lunes siguiente
  const monday = d => new Date(+d + (8 - d.getUTCDay()) % 7 * DAY), e = easter(y), at = n => new Date(+e + n * DAY);
  return [[utc(y, 1, 1), 'Año Nuevo'], [monday(utc(y, 1, 6)), 'Reyes Magos'], [monday(utc(y, 3, 19)), 'San José'], [at(-3), 'Jueves Santo'], [at(-2), 'Viernes Santo'], [utc(y, 5, 1), 'Día del Trabajo'], [at(43), 'Ascensión'], [at(64), 'Corpus Christi'], [at(71), 'Sagrado Corazón'], [monday(utc(y, 6, 29)), 'San Pedro y San Pablo'], [utc(y, 7, 20), 'Independencia'], [utc(y, 8, 7), 'Batalla de Boyacá'], [monday(utc(y, 8, 15)), 'Asunción'], [monday(utc(y, 10, 12)), 'Día de la Raza'], [monday(utc(y, 11, 1)), 'Todos los Santos'], [monday(utc(y, 11, 11)), 'Independencia de Cartagena'], [utc(y, 12, 8), 'Inmaculada Concepción'], [utc(y, 12, 25), 'Navidad']].sort((a, b) => a[0] - b[0]).map(([d, name]) => ({ date: key(d), name }));
}
export const today = (now = new Date()) => key(new Date(+now - 5 * 36e5)); // Colombia siempre es UTC-5
export function nextHoliday(now = new Date()) {
  const t = today(now), y = +t.slice(0, 4), h = [...holidays(y), ...holidays(y + 1)].find(q => q.date >= t);
  return { ...h, days: Math.round((Date.parse(h.date) - Date.parse(t)) / DAY) };
}
// Carnaval: sabado a martes antes del Miercoles de Ceniza
export function carnival(now = new Date()) {
  const t = today(now); for (const y of [+t.slice(0, 4), +t.slice(0, 4) + 1]) { const e = easter(y), a = key(new Date(+e - 50 * DAY)), b = key(new Date(+e - 47 * DAY)); if (b >= t) return { from: a, to: b, days: Math.round((Date.parse(a) - Date.parse(t)) / DAY) }; }
}
export function sun(now = new Date(), lat = 10.9685, lon = -74.7813) { // NOAA, en Barranquilla
  const t = today(now), n = Math.floor((Date.parse(t) - Date.UTC(+t.slice(0, 4), 0, 0)) / DAY), g = 2 * Math.PI / 365 * (n - 1 + .5), { sin, cos, tan, PI } = Math, r = PI / 180;
  const eq = 229.18 * (.000075 + .001868 * cos(g) - .032077 * sin(g) - .014615 * cos(2 * g) - .040849 * sin(2 * g)), dec = .006918 - .399912 * cos(g) + .070257 * sin(g) - .006758 * cos(2 * g) + .000907 * sin(2 * g) - .002697 * cos(3 * g) + .00148 * sin(3 * g);
  const ha = Math.acos(cos(90.833 * r) / (cos(lat * r) * cos(dec)) - tan(lat * r) * tan(dec)) / r, hm = m => { m = Math.round(m) - 300; return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
  return { rise: hm(720 - 4 * (lon + ha) - eq), set: hm(720 - 4 * (lon - ha) - eq) };
}
