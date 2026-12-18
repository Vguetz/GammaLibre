//! Horario del modo noche: a la puesta del sol (cálculo NOAA simplificado) o en un horario fijo.
use chrono::{Datelike, Local, Timelike};

/// Minutos locales (desde las 00:00) de salida y puesta del sol. None en noche/día polar.
pub fn sun_times(lat: f64, lon: f64) -> Option<(f64, f64)> {
    let now = Local::now();
    let doy = now.ordinal() as f64;
    let tz = now.offset().local_minus_utc() as f64 / 60.0;
    let g = 2.0 * std::f64::consts::PI / 365.0 * (doy - 1.0);
    let eqtime = 229.18 * (0.000075 + 0.001868 * g.cos() - 0.032077 * g.sin() - 0.014615 * (2.0 * g).cos() - 0.040849 * (2.0 * g).sin());
    let decl = 0.006918 - 0.399912 * g.cos() + 0.070257 * g.sin() - 0.006758 * (2.0 * g).cos() + 0.000907 * (2.0 * g).sin()
        - 0.002697 * (3.0 * g).cos() + 0.00148 * (3.0 * g).sin();
    let lat_r = lat.to_radians();
    let cos_ha = (90.833f64.to_radians().cos() / (lat_r.cos() * decl.cos())) - lat_r.tan() * decl.tan();
    if !(-1.0..=1.0).contains(&cos_ha) {
        return None;
    }
    let ha = cos_ha.acos().to_degrees();
    let noon = 720.0 - 4.0 * lon - eqtime + tz;
    Some((noon - 4.0 * ha, noon + 4.0 * ha))
}

pub fn minutes_now() -> f64 {
    let n = Local::now();
    n.hour() as f64 * 60.0 + n.minute() as f64
}

/// ¿Debería estar el modo noche ahora? `from`/`to` en minutos; cruza la medianoche si from > to.
pub fn in_window(now: f64, from: f64, to: f64) -> bool {
    if from <= to { now >= from && now < to } else { now >= from || now < to }
}

/// Ubicación aproximada según la zona horaria de Windows (sin pedir permisos ni usar internet).
pub fn default_location() -> (f64, f64) {
    let tz = crate::win::time_zone_key();
    let table: &[(&str, f64, f64)] = &[
        ("Montevideo", -34.9, -56.2), ("Argentina", -34.6, -58.4), ("SA Eastern", -34.6, -58.4), ("E. South America", -23.5, -46.6),
        ("Pacific SA", -33.4, -70.6), ("SA Pacific", 4.7, -74.1), ("Paraguay", -25.3, -57.6), ("SA Western", -16.5, -68.1),
        ("Venezuela", 10.5, -66.9), ("Central Standard Time (Mexico)", 19.4, -99.1), ("Mexico", 19.4, -99.1), ("Central America", 14.6, -90.5),
        ("Eastern", 40.7, -74.0), ("Central Standard", 41.9, -87.6), ("Mountain", 39.7, -105.0), ("Pacific Standard", 34.1, -118.2),
        ("Romance", 40.4, -3.7), ("W. Europe", 52.5, 13.4), ("GMT", 51.5, -0.1), ("Central Europe", 50.1, 14.4),
        ("Russian", 55.8, 37.6), ("Tokyo", 35.7, 139.7), ("Korea", 37.6, 127.0), ("China", 39.9, 116.4), ("India", 28.6, 77.2),
        ("AUS Eastern", -33.9, 151.2), ("Turkey", 41.0, 29.0), ("SE Asia", 13.8, 100.5),
    ];
    table.iter().find(|(k, _, _)| tz.contains(k)).map(|&(_, a, b)| (a, b)).unwrap_or((-34.9, -56.2))
}
