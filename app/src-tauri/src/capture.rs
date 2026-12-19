//! Captura de pantalla para la galería: "antes" (lo que manda el juego) y "después" (con el preset).
//! Las capturas de Windows no incluyen la rampa de gamma, así que el "después" se calcula.
use crate::config::ColorSettings;

#[cfg(windows)]
fn grab_primary() -> Option<(usize, usize, Vec<u8>)> {
    use windows_sys::Win32::Graphics::Gdi::*;
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};
    unsafe {
        let (w, h) = (GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN));
        let screen = GetDC(std::ptr::null_mut());
        let mem = CreateCompatibleDC(screen);
        let bmp = CreateCompatibleBitmap(screen, w, h);
        let old = SelectObject(mem, bmp as _);
        BitBlt(mem, 0, 0, w, h, screen, 0, 0, SRCCOPY);
        let mut info: BITMAPINFO = std::mem::zeroed();
        info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
        info.bmiHeader.biWidth = w;
        info.bmiHeader.biHeight = -h;
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 32;
        let mut buf = vec![0u8; (w * h * 4) as usize];
        let lines = GetDIBits(mem, bmp, 0, h as u32, buf.as_mut_ptr() as _, &mut info, DIB_RGB_COLORS);
        SelectObject(mem, old);
        DeleteObject(bmp as _);
        DeleteDC(mem);
        ReleaseDC(std::ptr::null_mut(), screen);
        (lines > 0).then_some((w as usize, h as usize, buf))
    }
}

/// Devuelve (antes, después) como JPEG, a lo sumo 1280 px de ancho.
pub fn shots(s: &ColorSettings) -> Result<(Vec<u8>, Vec<u8>), String> {
    let (w, h, bgra) = grab_primary().ok_or("No pude capturar la pantalla")?;
    let scale = (1280.0 / w as f64).min(1.0);
    let (ow, oh) = (((w as f64) * scale) as usize, ((h as f64) * scale) as usize);
    let mut before = vec![0u8; ow * oh * 3];
    for y in 0..oh {
        let sy = ((y as f64 / scale) as usize).min(h - 1);
        for x in 0..ow {
            let sx = ((x as f64 / scale) as usize).min(w - 1);
            let i = (sy * w + sx) * 4;
            let o = (y * ow + x) * 3;
            before[o] = bgra[i + 2];
            before[o + 1] = bgra[i + 1];
            before[o + 2] = bgra[i];
        }
    }
    // tabla de 33³ para no correr todo el proceso por píxel
    let f = crate::cube::pipeline_pub(s);
    const N: usize = 33;
    let mut lut = vec![[0.0f64; 3]; N * N * N];
    for b in 0..N {
        for g in 0..N {
            for r in 0..N {
                let k = |v: usize| v as f64 / (N - 1) as f64;
                lut[r + g * N + b * N * N] = f([k(r), k(g), k(b)]);
            }
        }
    }
    let mut after = before.clone();
    for px in after.chunks_mut(3) {
        let idx = |v: u8| ((v as usize * (N - 1) + 127) / 255).min(N - 1);
        let c = lut[idx(px[0]) + idx(px[1]) * N + idx(px[2]) * N * N];
        for ch in 0..3 {
            px[ch] = (c[ch] * 255.0).round() as u8;
        }
    }
    let enc = |px: &[u8]| -> Result<Vec<u8>, String> {
        let mut out = Vec::new();
        jpeg_encoder::Encoder::new(&mut out, 82)
            .encode(px, ow as u16, oh as u16, jpeg_encoder::ColorType::Rgb)
            .map_err(|e| e.to_string())?;
        Ok(out)
    };
    Ok((enc(&before)?, enc(&after)?))
}

/// Captura del monitor principal como JPEG (a lo sumo `max_w` px de ancho), sin procesar.
pub fn grab_jpeg(max_w: usize) -> Result<Vec<u8>, String> {
    let (w, h, bgra) = grab_primary().ok_or("No pude capturar la pantalla")?;
    let scale = (max_w as f64 / w as f64).min(1.0);
    let (ow, oh) = (((w as f64) * scale) as usize, ((h as f64) * scale) as usize);
    let mut rgb = vec![0u8; ow * oh * 3];
    for y in 0..oh {
        let sy = ((y as f64 / scale) as usize).min(h - 1);
        for x in 0..ow {
            let sx = ((x as f64 / scale) as usize).min(w - 1);
            let i = (sy * w + sx) * 4;
            let o = (y * ow + x) * 3;
            rgb[o] = bgra[i + 2];
            rgb[o + 1] = bgra[i + 1];
            rgb[o + 2] = bgra[i];
        }
    }
    let mut out = Vec::new();
    jpeg_encoder::Encoder::new(&mut out, 88)
        .encode(&rgb, ow as u16, oh as u16, jpeg_encoder::ColorType::Rgb)
        .map_err(|e| e.to_string())?;
    Ok(out)
}

/// Lado de la tabla de color que se manda a la interfaz (LUT_N³ entradas RGB).
pub const LUT_N: usize = 33;

/// Tabla de color de los ajustes (orden r + g·N + b·N², 3 bytes por entrada) para recalcular capturas en vivo.
pub fn lut_bytes(s: &ColorSettings) -> Vec<u8> {
    let f = crate::cube::pipeline_pub(s);
    let n = LUT_N;
    let mut out = Vec::with_capacity(n * n * n * 3);
    for b in 0..n {
        for g in 0..n {
            for r in 0..n {
                let k = |v: usize| v as f64 / (n - 1) as f64;
                let c = f([k(r), k(g), k(b)]);
                for ch in c {
                    out.push((ch.clamp(0.0, 1.0) * 255.0).round() as u8);
                }
            }
        }
    }
    out
}
