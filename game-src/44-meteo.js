/* ------------------------------------------------------------------ the real weather of Marseille, now (2 December 2026)
   A choice of the menu's « Ambiance »: « Météo réelle · Marseille maintenant ». The sky of the flight is chosen from the weather
   that Open-Meteo gives for the Vieux-Port at this moment (open data of the national weather services, CC BY 4.0, no key, read
   straight from the browser): night after sunset, the storm with thunder or real rain, the mistral when the wind comes from the north-west
   quarter at 30 km/h and more, dawn just after sunrise, the golden hour before sunset, plain day otherwise. The wind's real direction
   turns the trees, the rain, the dust and the sails; under the mistral its real speed is what pushes the drone and what the display reads;
   on a clear day the clouds follow the real cover. The answer is kept 15 minutes on the device; without network the last one is used,
   and with none at all the sky is the plain day until it comes. The presets of 15-ambiance.js are changed in place and put back
   when another choice is made. */
const METEO = { LAT: 43.2965, LON: 5.3698, TTL: 15 * 60e3, KEY: 'drone-bureau-meteo-reelle',
  URL: 'https://api.open-meteo.com/v1/forecast?latitude=43.2965&longitude=5.3698&current=temperature_2m,weather_code,cloud_cover,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day&daily=sunrise,sunset&timezone=Europe%2FParis&forecast_days=1&wind_speed_unit=kmh' };
const meteo = { data: null, busy: null, base: null, id: null };

/* the answer, from the device if it is fresh, else from Open-Meteo; when it arrives late and the real weather is still chosen, the sky changes */
function meteoLoad() {
  try { const s = JSON.parse(store.get(METEO.KEY) || 'null'); meteo.data = s && s.current ? s : null; } catch { meteo.data = null; }     // the device's copy is the one that counts
  if (meteo.busy || (meteo.data && Date.now() - meteo.data.at < METEO.TTL)) return meteo.busy || Promise.resolve(meteo.data);
  meteo.busy = fetch(METEO.URL, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    meteo.busy = null; if (!j || !j.current) return meteo.data;
    j.at = Date.now(); meteo.data = j; store.set(METEO.KEY, JSON.stringify(j));
    if (settings.ambChoice === 'reel' && settings.weather) setAmbiance(meteoAmbiance());
    return j;
  }).catch(() => { meteo.busy = null; return meteo.data; });
  return meteo.busy;
}

/* which preset; and the presets set to the real wind and clouds */
function meteoPick(c, d, off) {
  const t = Date.now(), at = (s) => (s ? Date.parse(s + 'Z') - (off || 0) * 1e3 : NaN), rise = at(d && d.sunrise && d.sunrise[0]), set = at(d && d.sunset && d.sunset[0]);
  const code = c.weather_code | 0, rain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82), from = c.wind_direction_10m, kmh = c.wind_speed_10m || 0, gust = c.wind_gusts_10m || 0;
  if (code >= 95) return 'orage';                                                    // thunder, day or night
  if (!c.is_day) return 'nuit';
  if (rain && (c.precipitation || 0) >= 1) return 'orage';
  if ((from >= 270 || from <= 20) && (kmh >= 30 || gust >= 55)) return 'mistral';
  if (t - rise >= 0 && t - rise < 75 * 60e3) return 'aube';
  if (set - t >= 0 && set - t < 100 * 60e3) return 'doree';
  return 'jour';
}
function meteoAmbiance() {
  meteoLoad(); const j = meteo.data; meteoReset(); if (!j) return 'jour';
  const c = j.current, U = amb.uni.uWindDir.value, b = (c.wind_direction_10m || 0) * DEG, id = meteoPick(c, j.daily, j.utc_offset_seconds);
  meteo.base = { dir: U.clone(), mistral: AMBIANCES.mistral.wind, sun: AMBIANCES.jour.sun, cloud: ['aube', 'jour', 'doree'].map((k) => AMBIANCES[k].cloud[0]) };
  AMBIANCES.jour.sun = meteoSun(new Date());                                             // plain day: the sun where it stands now
  U.set(-Math.sin(b), Math.cos(b));                                                     // the direction the wind blows to: x east, z south
  AMBIANCES.mistral.wind = clamp(Math.max(c.wind_speed_10m || 0, (c.wind_gusts_10m || 0) * 0.7) / VENT.KMH, 0.5, 1.8);
  const cov = clamp((c.cloud_cover || 0) / 100, 0, 1); for (const k of ['aube', 'jour', 'doree']) AMBIANCES[k].cloud[0] = 0.04 + 0.62 * cov;
  meteo.id = id; return id;
}
function meteoReset() {
  const B = meteo.base; if (!B) return; meteo.base = null;
  amb.uni.uWindDir.value.copy(B.dir); AMBIANCES.mistral.wind = B.mistral; AMBIANCES.jour.sun = B.sun; ['aube', 'jour', 'doree'].forEach((k, i) => (AMBIANCES[k].cloud[0] = B.cloud[i]));
}
/* where the sun stands over Marseille at a given time: [azimuth from the north, clockwise; elevation], degrees, to a degree or so */
function meteoSun(t) {
  const n = (t - Date.UTC(t.getUTCFullYear(), 0, 0)) / 864e5, dec = -23.44 * Math.cos(2 * Math.PI / 365 * (n + 10)) * DEG, phi = METEO.LAT * DEG;
  const H = (15 * (t.getUTCHours() + t.getUTCMinutes() / 60 + METEO.LON / 15 - 12)) * DEG;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) / DEG + 180;
  return [az, Math.max(12, el / DEG)];
}
/* the line of the menu */
function meteoLabel() {
  const j = meteo.data; if (!j) return 'Météo réelle · Marseille maintenant';
  const c = j.current, v = Math.round(c.wind_speed_10m || 0), from = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((c.wind_direction_10m || 0) % 360) / 45) % 8];
  return `Météo réelle · ${Math.round(c.temperature_2m)} °C, vent ${from} ${v} km/h`;
}
