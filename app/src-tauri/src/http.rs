//! API local para el plugin de Stream Deck (y cualquier otra herramienta): sólo 127.0.0.1.
//! Una página web no puede usarla: se rechaza cualquier pedido con "Origin" de un sitio (http/https).
//! Herramientas locales (curl, scripts) y el plugin de Stream Deck (origen file:// o null) sí.
use std::io::{Read, Write};
use std::net::TcpListener;

pub const PORT: u16 = 54330;

pub fn serve(handler: impl Fn(&str, &str, &[(String, String)]) -> (u16, String) + Send + 'static) {
    std::thread::spawn(move || {
        let Ok(listener) = TcpListener::bind(("127.0.0.1", PORT)) else { return };
        for stream in listener.incoming().flatten() {
            let mut stream = stream;
            let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(2)));
            let mut buf = [0u8; 4096];
            let n = stream.read(&mut buf).unwrap_or(0);
            let req = String::from_utf8_lossy(&buf[..n]);
            let mut lines = req.lines();
            let first = lines.next().unwrap_or("");
            let mut parts = first.split_whitespace();
            let method = parts.next().unwrap_or("").to_string();
            let target = parts.next().unwrap_or("/").to_string();
            let origin = lines
                .find(|l| l.to_ascii_lowercase().starts_with("origin:"))
                .map(|l| l[7..].trim().to_ascii_lowercase());
            let allowed = match &origin {
                None => true,
                Some(o) => o == "null" || o.starts_with("file://") || o.starts_with("qrc://"),
            };
            let cors = if origin.is_some() && allowed { "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST\r\n" } else { "" };
            if method == "OPTIONS" {
                let _ = write!(stream, "HTTP/1.1 204 No Content\r\n{cors}Content-Length: 0\r\nConnection: close\r\n\r\n");
                continue;
            }
            let (path, query) = target.split_once('?').unwrap_or((&target, ""));
            let params: Vec<(String, String)> = query
                .split('&')
                .filter_map(|kv| kv.split_once('='))
                .map(|(k, v)| (k.to_string(), crate::decode_pub(v)))
                .collect();
            let (status, body) = if allowed { handler(&method, path, &params) } else { (403, "{\"error\":\"origen no permitido\"}".into()) };
            let _ = write!(
                stream,
                "HTTP/1.1 {status} OK\r\n{cors}Content-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
        }
    });
}
