//! Ajustes reales del monitor por DDC/CI (los mismos del menú del monitor): brillo, contraste, nitidez.
use serde::Serialize;

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct Feature {
    pub value: u32,
    pub max: u32,
}

#[derive(Serialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct MonitorHw {
    pub device: String,
    pub name: String,
    pub brightness: Option<Feature>,
    pub contrast: Option<Feature>,
    pub sharpness: Option<Feature>,
}

pub const BRIGHTNESS: u8 = 0x10;
pub const CONTRAST: u8 = 0x12;
pub const SHARPNESS: u8 = 0x87;

#[cfg(windows)]
mod sys {
    use super::*;
    use windows_sys::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetNumberOfPhysicalMonitorsFromHMONITOR, GetPhysicalMonitorsFromHMONITOR, GetVCPFeatureAndVCPFeatureReply,
        SetVCPFeature, PHYSICAL_MONITOR,
    };
    use windows_sys::Win32::Foundation::{BOOL, LPARAM, RECT};
    use windows_sys::Win32::Graphics::Gdi::{EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFO, MONITORINFOEXW};

    unsafe extern "system" fn collect(h: HMONITOR, _: HDC, _: *mut RECT, data: LPARAM) -> BOOL {
        let list = &mut *(data as *mut Vec<(String, HMONITOR)>);
        let mut mi: MONITORINFOEXW = std::mem::zeroed();
        mi.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        if GetMonitorInfoW(h, &mut mi as *mut _ as *mut MONITORINFO) != 0 {
            let len = mi.szDevice.iter().position(|&c| c == 0).unwrap_or(32);
            list.push((String::from_utf16_lossy(&mi.szDevice[..len]), h));
        }
        1
    }

    fn with_physical<T>(device: Option<&str>, mut f: impl FnMut(&str, &PHYSICAL_MONITOR) -> Option<T>) -> Vec<T> {
        let mut list: Vec<(String, HMONITOR)> = Vec::new();
        let mut out = Vec::new();
        unsafe {
            EnumDisplayMonitors(std::ptr::null_mut(), std::ptr::null(), Some(collect), &mut list as *mut _ as LPARAM);
            for (name, h) in list {
                if device.is_some_and(|d| !d.eq_ignore_ascii_case(&name)) {
                    continue;
                }
                let mut n = 0u32;
                if GetNumberOfPhysicalMonitorsFromHMONITOR(h, &mut n) == 0 || n == 0 {
                    continue;
                }
                let mut phys: Vec<PHYSICAL_MONITOR> = vec![std::mem::zeroed(); n as usize];
                if GetPhysicalMonitorsFromHMONITOR(h, n, phys.as_mut_ptr()) == 0 {
                    continue;
                }
                if let Some(first) = phys.first() {
                    if let Some(v) = f(&name, first) {
                        out.push(v);
                    }
                }
                DestroyPhysicalMonitors(n, phys.as_ptr());
            }
        }
        out
    }

    fn get(p: &PHYSICAL_MONITOR, code: u8) -> Option<Feature> {
        let (mut cur, mut max) = (0u32, 0u32);
        let ok = unsafe { GetVCPFeatureAndVCPFeatureReply(p.hPhysicalMonitor, code, std::ptr::null_mut(), &mut cur, &mut max) } != 0;
        (ok && max > 0).then_some(Feature { value: cur, max })
    }

    pub fn read_all() -> Vec<MonitorHw> {
        with_physical(None, |name, p| {
            let desc = { p.szPhysicalMonitorDescription }; // copia: el struct está empaquetado
            let desc_len = desc.iter().position(|&c| c == 0).unwrap_or(128);
            Some(MonitorHw {
                device: name.to_string(),
                name: String::from_utf16_lossy(&desc[..desc_len]),
                brightness: get(p, BRIGHTNESS),
                contrast: get(p, CONTRAST),
                sharpness: get(p, SHARPNESS),
            })
        })
    }

    pub fn set(device: &str, code: u8, value: u32) -> bool {
        !with_physical(Some(device), |_, p| (unsafe { SetVCPFeature(p.hPhysicalMonitor, code, value) } != 0).then_some(())).is_empty()
    }
}

pub fn read_all() -> Vec<MonitorHw> {
    sys::read_all()
}
pub fn set(device: &str, code: u8, value: u32) -> bool {
    sys::set(device, code, value)
}
