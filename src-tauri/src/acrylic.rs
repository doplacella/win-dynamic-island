use serde::{Deserialize, Serialize};
use std::f32::consts::{FRAC_PI_2, PI};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

const ARC_STEPS: usize = 20;

#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotchBackdropGeometry {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub ear_radius: f64,
    pub bottom_radius: f64,
    pub visible: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotchAcrylicStatus {
    pub supported: bool,
    pub active: bool,
    pub backend: String,
    pub reason: String,
}

impl Default for NotchAcrylicStatus {
    fn default() -> Self {
        Self {
            supported: false,
            active: false,
            backend: "fallback".to_string(),
            reason: "Inizializzazione non ancora eseguita".to_string(),
        }
    }
}

static ACRYLIC_STATUS: OnceLock<Mutex<NotchAcrylicStatus>> = OnceLock::new();

fn status_cell() -> &'static Mutex<NotchAcrylicStatus> {
    ACRYLIC_STATUS.get_or_init(|| Mutex::new(NotchAcrylicStatus::default()))
}

fn update_status(app: Option<&AppHandle>, next: NotchAcrylicStatus) {
    if let Ok(mut guard) = status_cell().lock() {
        *guard = next.clone();
    }
    if let Some(handle) = app {
        let _ = handle.emit("system:acrylic-status", &next);
    }
}

#[tauri::command]
pub fn get_notch_acrylic_status() -> NotchAcrylicStatus {
    status_cell()
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

#[cfg(any(windows, test))]
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct GdiPoint {
    x: i32,
    y: i32,
}

#[cfg(any(windows, test))]
fn push_arc_gdi_points(
    pts: &mut Vec<GdiPoint>,
    cx: f32,
    cy: f32,
    r: f32,
    start_angle: f32,
    end_angle: f32,
) {
    for i in 0..=ARC_STEPS {
        let t = i as f32 / ARC_STEPS as f32;
        let a = start_angle + (end_angle - start_angle) * t;
        let px = (cx + r * a.cos()).round() as i32;
        let py = (cy + r * a.sin()).round() as i32;
        let next = GdiPoint { x: px, y: py };
        if pts.last().copied() != Some(next) {
            pts.push(next);
        }
    }
}

/// Costruisce il poligono della silhouette curva della notch (raccordi concavi superiori
/// e angoli inferiori arrotondati) in pixel fisici, leggermente incassato (0.75px logici)
/// così che il bordo SVG antialiasato della finestra principale copra lo scalino 1px dell'HRGN.
#[cfg(any(windows, test))]
fn build_notch_polygon_gdi_points(
    geom: &NotchBackdropGeometry,
    scale: f64,
) -> Option<Vec<GdiPoint>> {
    let s = scale.max(0.5) as f32;
    let left_outer = (geom.x as f32) * s;
    let top_y = (geom.y as f32) * s;
    let total_w = (geom.width as f32) * s;
    let total_h = (geom.height as f32) * s;
    if total_w < 8.0 || total_h < 6.0 {
        return None;
    }

    let inset = (0.75 * s).max(0.5);
    let ear_r = ((geom.ear_radius as f32) * s).clamp(2.0, (total_w * 0.25).max(2.0));
    let bot_y = (top_y + total_h - inset).max(top_y + 2.0);
    let right_outer = left_outer + total_w;
    let left_inner = left_outer + ear_r + inset;
    let right_inner = right_outer - ear_r - inset;
    if right_inner <= left_inner + 4.0 {
        return None;
    }

    let eff_h = bot_y - top_y;
    let max_bot_r = ((right_inner - left_inner) * 0.48).min(eff_h * 0.9);
    let bot_r = ((geom.bottom_radius as f32) * s - inset).clamp(2.0, max_bot_r.max(2.0));
    let vertical_end_y = (bot_y - bot_r).max(top_y + ear_r);
    let right_flat_x = (right_inner - bot_r).max(left_inner);
    let left_flat_x = (left_inner + bot_r).min(right_flat_x);

    let mut pts = Vec::with_capacity((ARC_STEPS + 1) * 4 + 2);
    // Spigolo esterno superiore sinistro
    pts.push(GdiPoint {
        x: (left_outer + inset).round() as i32,
        y: top_y.round() as i32,
    });
    // Raccordo concavo superiore destro
    push_arc_gdi_points(
        &mut pts,
        right_inner + ear_r,
        top_y + ear_r,
        ear_r,
        -FRAC_PI_2,
        -PI,
    );
    // Lato destro + angolo inferiore destro convesso
    push_arc_gdi_points(&mut pts, right_flat_x, vertical_end_y, bot_r, 0.0, FRAC_PI_2);
    // Base inferiore + angolo inferiore sinistro convesso
    push_arc_gdi_points(&mut pts, left_flat_x, vertical_end_y, bot_r, FRAC_PI_2, PI);
    // Lato sinistro + raccordo concavo superiore sinistro
    push_arc_gdi_points(
        &mut pts,
        left_inner - ear_r,
        top_y + ear_r,
        ear_r,
        0.0,
        -FRAC_PI_2,
    );

    if pts.len() >= 2 && pts.first() == pts.last() {
        pts.pop();
    }
    if pts.len() < 3 {
        return None;
    }
    Some(pts)
}

#[cfg(windows)]
mod win {
    use super::{build_notch_polygon_gdi_points, update_status, GdiPoint, NotchAcrylicStatus, NotchBackdropGeometry};
    use std::ffi::c_void;
    use std::sync::{mpsc, Mutex, OnceLock};
    use tauri::AppHandle;
    use windows::core::w;
    use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::Graphics::Gdi::HBRUSH;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW,
        PostMessageW, RegisterClassW, SetWindowPos, ShowWindow, TranslateMessage, HMENU, MSG,
        SWP_NOACTIVATE, SW_HIDE, SW_SHOWNOACTIVATE, WM_APP, WNDCLASSW, WS_DISABLED,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
    };

    const WM_MOUSEACTIVATE_MSG: u32 = 0x0021;
    const WM_NCHITTEST_MSG: u32 = 0x0084;
    const HTTRANSPARENT_VAL: isize = -1;
    const MA_NOACTIVATE_VAL: isize = 3;
    const WM_APP_PROCESS_QUEUE: u32 = WM_APP + 41;
    const WM_APP_SHUTDOWN: u32 = WM_APP + 42;

    const GDI_BLACK_BRUSH: i32 = 4;
    const GDI_WINDING: i32 = 2;

    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWA_BORDER_COLOR: u32 = 34;
    const DWMWCP_DONOTROUND: i32 = 1;
    const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;

    const WCA_ACCENT_POLICY: u32 = 19;
    const ACCENT_ENABLE_BLURBEHIND: u32 = 3;
    const ACCENT_ENABLE_ACRYLICBLURBEHIND: u32 = 4;
    // Alpha minimo (0x02 in 0xAABBGGRR): attiva Acrylic reale su Win10/11 senza alterare la tinta del frontend
    const ACRYLIC_GRADIENT_COLOR: u32 = 0x0200_0000;

    #[repr(C)]
    struct DwmMargins {
        cx_left_width: i32,
        cx_right_width: i32,
        cy_top_height: i32,
        cy_bottom_height: i32,
    }

    #[repr(C)]
    struct AccentPolicy {
        accent_state: u32,
        accent_flags: u32,
        gradient_color: u32,
        animation_id: u32,
    }

    #[repr(C)]
    struct WindowCompositionAttribData {
        attrib: u32,
        pv_data: *mut c_void,
        cb_data: usize,
    }

    type SetWindowCompositionAttributeFn =
        unsafe extern "system" fn(hwnd: *mut c_void, data: *mut WindowCompositionAttribData) -> i32;

    #[link(name = "kernel32")]
    extern "system" {
        fn GetModuleHandleW(lp_module_name: *const u16) -> *mut c_void;
        fn GetProcAddress(h_module: *mut c_void, lp_proc_name: *const u8) -> *mut c_void;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn CreatePolygonRgn(pptl: *const GdiPoint, c_point: i32, i_mode: i32) -> *mut c_void;
        fn DeleteObject(ho: *mut c_void) -> i32;
        fn GetStockObject(i: i32) -> *mut c_void;
    }

    #[link(name = "user32")]
    extern "system" {
        fn SetWindowRgn(hwnd: *mut c_void, hrgn: *mut c_void, b_redraw: i32) -> i32;
    }

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmExtendFrameIntoClientArea(hwnd: *mut c_void, p_mar_inset: *const DwmMargins) -> i32;
        fn DwmSetWindowAttribute(
            hwnd: *mut c_void,
            dw_attribute: u32,
            pv_attribute: *const c_void,
            cb_attribute: u32,
        ) -> i32;
    }

    #[derive(Debug, Clone, Copy)]
    struct WindowTransformCmd {
        main_hwnd_raw: isize,
        x_px: i32,
        y_px: i32,
        width_px: i32,
        height_px: i32,
        scale_factor: f64,
    }

    enum BackdropMsg {
        Transform(WindowTransformCmd),
        Geometry(NotchBackdropGeometry),
        FullscreenHidden(bool),
    }

    struct BackdropSenderHandle {
        tx: mpsc::Sender<BackdropMsg>,
        hwnd_raw: isize,
    }

    static BACKDROP_HANDLE: OnceLock<Mutex<Option<BackdropSenderHandle>>> = OnceLock::new();
    static PENDING_GEOM: OnceLock<Mutex<Option<NotchBackdropGeometry>>> = OnceLock::new();

    fn handle_cell() -> &'static Mutex<Option<BackdropSenderHandle>> {
        BACKDROP_HANDLE.get_or_init(|| Mutex::new(None))
    }

    fn pending_geom_cell() -> &'static Mutex<Option<NotchBackdropGeometry>> {
        PENDING_GEOM.get_or_init(|| Mutex::new(None))
    }

    unsafe extern "system" fn backdrop_wndproc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_NCHITTEST_MSG => LRESULT(HTTRANSPARENT_VAL),
            WM_MOUSEACTIVATE_MSG => LRESULT(MA_NOACTIVATE_VAL),
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    unsafe fn enable_dwm_acrylic(hwnd: HWND) -> Result<(&'static str, &'static str), String> {
        let glass_margins = DwmMargins {
            cx_left_width: -1,
            cx_right_width: -1,
            cy_top_height: -1,
            cy_bottom_height: -1,
        };
        let _ = DwmExtendFrameIntoClientArea(hwnd.0, &glass_margins);

        let no_round: i32 = DWMWCP_DONOTROUND;
        let _ = DwmSetWindowAttribute(
            hwnd.0,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            (&no_round as *const i32).cast(),
            std::mem::size_of::<i32>() as u32,
        );

        let no_border: u32 = DWMWA_COLOR_NONE;
        let _ = DwmSetWindowAttribute(
            hwnd.0,
            DWMWA_BORDER_COLOR,
            (&no_border as *const u32).cast(),
            std::mem::size_of::<u32>() as u32,
        );

        let user32_name: Vec<u16> = "user32.dll\0".encode_utf16().collect();
        let user32 = GetModuleHandleW(user32_name.as_ptr());
        if user32.is_null() {
            return Err("user32.dll non disponibile per DWM Acrylic".to_string());
        }

        let proc = GetProcAddress(user32, b"SetWindowCompositionAttribute\0".as_ptr());
        if proc.is_null() {
            return Err("SetWindowCompositionAttribute non disponibile su questa build di Windows".to_string());
        }

        let set_wca: SetWindowCompositionAttributeFn =
            std::mem::transmute::<*mut c_void, SetWindowCompositionAttributeFn>(proc);

        let mut acrylic_policy = AccentPolicy {
            accent_state: ACCENT_ENABLE_ACRYLICBLURBEHIND,
            accent_flags: 0,
            gradient_color: ACRYLIC_GRADIENT_COLOR,
            animation_id: 0,
        };
        let mut data = WindowCompositionAttribData {
            attrib: WCA_ACCENT_POLICY,
            pv_data: (&mut acrylic_policy as *mut AccentPolicy).cast(),
            cb_data: std::mem::size_of::<AccentPolicy>(),
        };
        if set_wca(hwnd.0, &mut data) != 0 {
            return Ok((
                "dwm-acrylic",
                "Sfocatura Acrylic reale (DWM + maschera curva Win32) attiva",
            ));
        }

        let mut blur_policy = AccentPolicy {
            accent_state: ACCENT_ENABLE_BLURBEHIND,
            accent_flags: 0,
            gradient_color: 0,
            animation_id: 0,
        };
        let mut blur_data = WindowCompositionAttribData {
            attrib: WCA_ACCENT_POLICY,
            pv_data: (&mut blur_policy as *mut AccentPolicy).cast(),
            cb_data: std::mem::size_of::<AccentPolicy>(),
        };
        if set_wca(hwnd.0, &mut blur_data) != 0 {
            return Ok((
                "dwm-blur",
                "Sfocatura Blur nativa DWM (fallback Acrylic) attiva",
            ));
        }

        Err("DWM ha rifiutato Acrylic e BlurBehind su questa configurazione".to_string())
    }

    type RegionCacheKey = (i32, i32, i32, i32, i32, i32);

    fn region_cache_key(geom: &NotchBackdropGeometry, scale_factor: f64) -> RegionCacheKey {
        let s = scale_factor.max(0.5);
        (
            (geom.x * s).round() as i32,
            (geom.y * s).round() as i32,
            (geom.width * s).round() as i32,
            (geom.height * s).round() as i32,
            (geom.ear_radius * s).round() as i32,
            (geom.bottom_radius * s).round() as i32,
        )
    }

    unsafe fn apply_region_mask(
        hwnd: HWND,
        geom: Option<NotchBackdropGeometry>,
        scale_factor: f64,
        last_key: &mut Option<RegionCacheKey>,
    ) -> bool {
        let Some(g) = geom else {
            return false;
        };
        if !g.visible {
            return false;
        }

        let key = region_cache_key(&g, scale_factor);
        if *last_key == Some(key) {
            return true;
        }

        let Some(pts) = build_notch_polygon_gdi_points(&g, scale_factor) else {
            return false;
        };

        let hrgn = CreatePolygonRgn(pts.as_ptr(), pts.len() as i32, GDI_WINDING);
        if hrgn.is_null() {
            return false;
        }

        let res = SetWindowRgn(hwnd.0, hrgn, 1);
        if res == 0 {
            // Solo in caso di errore il chiamante conserva la proprietà dell'HRGN
            let _ = DeleteObject(hrgn);
            return false;
        }

        *last_key = Some(key);
        true
    }

    fn position_behind_main(backdrop_hwnd: HWND, tf: &WindowTransformCmd, visible: bool) {
        unsafe {
            if !visible {
                let _ = ShowWindow(backdrop_hwnd, SW_HIDE);
                return;
            }
            let insert_after = if tf.main_hwnd_raw != 0 {
                HWND(tf.main_hwnd_raw as *mut c_void)
            } else {
                HWND(-1isize as *mut c_void) // HWND_TOPMOST
            };
            let _ = SetWindowPos(
                backdrop_hwnd,
                insert_after,
                tf.x_px,
                tf.y_px,
                tf.width_px.max(64),
                tf.height_px.max(64),
                SWP_NOACTIVATE,
            );
            let _ = ShowWindow(backdrop_hwnd, SW_SHOWNOACTIVATE);
        }
    }

    pub fn sync_transform(
        app: Option<&AppHandle>,
        main_hwnd_raw: isize,
        x_px: i32,
        y_px: i32,
        width_px: i32,
        height_px: i32,
        scale_factor: f64,
    ) {
        let cmd = WindowTransformCmd {
            main_hwnd_raw,
            x_px,
            y_px,
            width_px,
            height_px,
            scale_factor,
        };

        {
            let guard = handle_cell().lock().unwrap();
            if let Some(h) = guard.as_ref() {
                let _ = h.tx.send(BackdropMsg::Transform(cmd));
                unsafe {
                    let _ = PostMessageW(
                        HWND(h.hwnd_raw as *mut c_void),
                        WM_APP_PROCESS_QUEUE,
                        WPARAM(0),
                        LPARAM(0),
                    );
                }
                return;
            }
        }

        let (tx, rx) = mpsc::channel::<BackdropMsg>();
        let app_clone = app.cloned();
        let initial_cmd = cmd;

        std::thread::spawn(move || unsafe {
            let class_name = w!("WinDynamicIslandAcrylicBackdrop");
            let black_brush = HBRUSH(GetStockObject(GDI_BLACK_BRUSH));
            let wc = WNDCLASSW {
                lpfnWndProc: Some(backdrop_wndproc),
                hInstance: HINSTANCE(std::ptr::null_mut()),
                hbrBackground: black_brush,
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassW(&wc);

            let Ok(hwnd) = CreateWindowExW(
                WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
                class_name,
                w!("WDI_AcrylicBackdrop"),
                WS_POPUP | WS_DISABLED,
                initial_cmd.x_px,
                initial_cmd.y_px,
                initial_cmd.width_px.max(64),
                initial_cmd.height_px.max(64),
                HWND(std::ptr::null_mut()),
                HMENU(std::ptr::null_mut()),
                HINSTANCE(std::ptr::null_mut()),
                None,
            ) else {
                update_status(
                    app_clone.as_ref(),
                    NotchAcrylicStatus {
                        supported: false,
                        active: false,
                        backend: "fallback".to_string(),
                        reason: "Impossibile creare la finestra backdrop Win32".to_string(),
                    },
                );
                return;
            };

            let (backend_id, active_reason) = match enable_dwm_acrylic(hwnd) {
                Ok(pair) => pair,
                Err(err) => {
                    let _ = DestroyWindow(hwnd);
                    update_status(
                        app_clone.as_ref(),
                        NotchAcrylicStatus {
                            supported: false,
                            active: false,
                            backend: "fallback".to_string(),
                            reason: err,
                        },
                    );
                    return;
                }
            };

            {
                let mut guard = handle_cell().lock().unwrap();
                *guard = Some(BackdropSenderHandle {
                    tx,
                    hwnd_raw: hwnd.0 as isize,
                });
            }

            let mut cur_tf = initial_cmd;
            let mut cur_geom: Option<NotchBackdropGeometry> =
                pending_geom_cell().lock().ok().and_then(|mut g| g.take());
            let mut last_rgn_key: Option<RegionCacheKey> = None;
            let mut fullscreen_hidden = false;
            let mut last_drawn_visible = false;

            let mut is_active = false;
            if let Some(g) = cur_geom {
                if g.visible {
                    is_active =
                        apply_region_mask(hwnd, Some(g), cur_tf.scale_factor, &mut last_rgn_key);
                    last_drawn_visible = is_active;
                    position_behind_main(hwnd, &cur_tf, is_active);
                }
            }

            update_status(
                app_clone.as_ref(),
                NotchAcrylicStatus {
                    supported: true,
                    active: is_active,
                    backend: backend_id.to_string(),
                    reason: active_reason.to_string(),
                },
            );

            let mut msg = MSG::default();
            loop {
                let ret = GetMessageW(&mut msg, HWND(std::ptr::null_mut()), 0, 0);
                if ret.0 <= 0 {
                    break;
                }
                if msg.hwnd == hwnd && msg.message == WM_APP_SHUTDOWN {
                    break;
                }
                if msg.hwnd == hwnd && msg.message == WM_APP_PROCESS_QUEUE {
                    let mut need_redraw = false;
                    let mut need_reposition = false;
                    while let Ok(item) = rx.try_recv() {
                        match item {
                            BackdropMsg::Transform(t) => {
                                if (cur_tf.scale_factor - t.scale_factor).abs() > 0.001 {
                                    last_rgn_key = None;
                                }
                                cur_tf = t;
                                need_redraw = true;
                                need_reposition = true;
                            }
                            BackdropMsg::Geometry(g) => {
                                cur_geom = Some(g);
                                need_redraw = true;
                            }
                            BackdropMsg::FullscreenHidden(hidden) => {
                                if fullscreen_hidden != hidden {
                                    fullscreen_hidden = hidden;
                                    need_reposition = true;
                                }
                            }
                        }
                    }

                    if need_redraw {
                        let wants_shape = cur_geom.map(|g| g.visible).unwrap_or(false);
                        let applied =
                            apply_region_mask(hwnd, cur_geom, cur_tf.scale_factor, &mut last_rgn_key);
                        if applied != last_drawn_visible || !wants_shape {
                            last_drawn_visible = applied;
                            need_reposition = true;
                            update_status(
                                app_clone.as_ref(),
                                NotchAcrylicStatus {
                                    supported: true,
                                    active: applied && !fullscreen_hidden,
                                    backend: backend_id.to_string(),
                                    reason: if applied {
                                        active_reason.to_string()
                                    } else {
                                        "Pronto (barra opaca o completamente trasparente)".to_string()
                                    },
                                },
                            );
                        }
                    }

                    if need_reposition {
                        let show_now = last_drawn_visible && !fullscreen_hidden;
                        position_behind_main(hwnd, &cur_tf, show_now);
                    }
                    continue;
                }
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }

            {
                let mut guard = handle_cell().lock().unwrap();
                *guard = None;
            }
            let _ = DestroyWindow(hwnd);
        });
    }

    pub fn update_geometry(geom: NotchBackdropGeometry) {
        if let Ok(guard) = handle_cell().lock() {
            if let Some(h) = guard.as_ref() {
                let _ = h.tx.send(BackdropMsg::Geometry(geom));
                unsafe {
                    let _ = PostMessageW(
                        HWND(h.hwnd_raw as *mut c_void),
                        WM_APP_PROCESS_QUEUE,
                        WPARAM(0),
                        LPARAM(0),
                    );
                }
                return;
            }
        }
        if let Ok(mut pending) = pending_geom_cell().lock() {
            *pending = Some(geom);
        }
    }

    pub fn set_fullscreen_hidden(hidden: bool) {
        if let Ok(guard) = handle_cell().lock() {
            if let Some(h) = guard.as_ref() {
                let _ = h.tx.send(BackdropMsg::FullscreenHidden(hidden));
                unsafe {
                    let _ = PostMessageW(
                        HWND(h.hwnd_raw as *mut c_void),
                        WM_APP_PROCESS_QUEUE,
                        WPARAM(0),
                        LPARAM(0),
                    );
                }
            }
        }
    }

    pub fn shutdown() {
        let hwnd_raw = handle_cell()
            .lock()
            .ok()
            .and_then(|g| g.as_ref().map(|h| h.hwnd_raw))
            .unwrap_or(0);
        if hwnd_raw != 0 {
            unsafe {
                let _ = PostMessageW(
                    HWND(hwnd_raw as *mut c_void),
                    WM_APP_SHUTDOWN,
                    WPARAM(0),
                    LPARAM(0),
                );
            }
        }
    }
}

#[cfg(not(windows))]
mod win {
    use super::{update_status, NotchAcrylicStatus, NotchBackdropGeometry};
    use tauri::AppHandle;

    pub fn sync_transform(
        app: Option<&AppHandle>,
        _main_hwnd_raw: isize,
        _x_px: i32,
        _y_px: i32,
        _width_px: i32,
        _height_px: i32,
        _scale_factor: f64,
    ) {
        update_status(
            app,
            NotchAcrylicStatus {
                supported: false,
                active: false,
                backend: "fallback".to_string(),
                reason: "Acrylic DWM disponibile solo su Windows".to_string(),
            },
        );
    }

    pub fn update_geometry(_geom: NotchBackdropGeometry) {}
    pub fn set_fullscreen_hidden(_hidden: bool) {}
    pub fn shutdown() {}
}

pub fn sync_backdrop_window_transform(
    app: Option<&AppHandle>,
    main_hwnd_raw: isize,
    x_px: i32,
    y_px: i32,
    width_px: i32,
    height_px: i32,
    scale_factor: f64,
) {
    win::sync_transform(app, main_hwnd_raw, x_px, y_px, width_px, height_px, scale_factor);
}

pub fn set_backdrop_fullscreen_hidden(hidden: bool) {
    win::set_fullscreen_hidden(hidden);
}

pub fn shutdown_notch_backdrop() {
    win::shutdown();
}

#[tauri::command]
pub fn update_notch_backdrop_geometry(geom: NotchBackdropGeometry) {
    win::update_geometry(geom);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_closed_curved_notch_polygon_and_rejects_tiny_rects() {
        let tiny = NotchBackdropGeometry {
            x: 0.0,
            y: 0.0,
            width: 4.0,
            height: 4.0,
            ear_radius: 16.0,
            bottom_radius: 20.0,
            visible: true,
        };
        assert!(build_notch_polygon_gdi_points(&tiny, 1.0).is_none());

        let geom = NotchBackdropGeometry {
            x: 100.0,
            y: 0.0,
            width: 400.0,
            height: 36.0,
            ear_radius: 16.0,
            bottom_radius: 20.0,
            visible: true,
        };
        let pts = build_notch_polygon_gdi_points(&geom, 1.5).unwrap();
        assert!(pts.len() >= 40);
        let min_x = pts.iter().map(|p| p.x).min().unwrap();
        let max_x = pts.iter().map(|p| p.x).max().unwrap();
        let min_y = pts.iter().map(|p| p.y).min().unwrap();
        let max_y = pts.iter().map(|p| p.y).max().unwrap();
        assert_eq!(min_y, 0);
        assert!(min_x >= 150 && max_x <= 750);
        assert!(max_y >= 52 && max_y <= 54);
    }
}
