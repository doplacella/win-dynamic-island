use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

const CURVE_STEPS: usize = 16;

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
    status_cell().lock().map(|g| g.clone()).unwrap_or_default()
}

#[cfg(any(windows, test))]
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct GdiPoint {
    x: i32,
    y: i32,
}

#[cfg(any(windows, test))]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct BackdropPixelRect {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

#[cfg(any(windows, test))]
#[derive(Debug, Clone, Copy)]
struct CanvasBoundsPx {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

/// Calcola il rettangolo fisico stretto della sola notch (non l'intero canvas 960×560),
/// ritagliato entro i confini della finestra principale, così che la sfocatura DWM non possa
/// mai estendersi al centro dello schermo neanche sulle build di Windows 11 che ignorano HRGN.
#[cfg(any(windows, test))]
fn compute_tight_backdrop_rect(
    geom: &NotchBackdropGeometry,
    canvas: CanvasBoundsPx,
    scale_factor: f64,
) -> Option<BackdropPixelRect> {
    if !geom.visible
        || !geom.x.is_finite()
        || !geom.y.is_finite()
        || !geom.width.is_finite()
        || !geom.height.is_finite()
    {
        return None;
    }
    let s = scale_factor.max(0.5);
    let max_w = canvas.width.max(0);
    let max_h = canvas.height.max(0);
    if max_w < 8 || max_h < 6 {
        return None;
    }

    let raw_left = (geom.x * s).round() as i32;
    let raw_top = (geom.y * s).round() as i32;
    let raw_w = (geom.width * s).round() as i32;
    let raw_h = (geom.height * s).round() as i32;
    if raw_w < 8 || raw_h < 6 {
        return None;
    }

    let left = raw_left.clamp(0, max_w);
    let top = raw_top.clamp(0, max_h);
    let right = raw_left.saturating_add(raw_w).clamp(left, max_w);
    let bottom = raw_top.saturating_add(raw_h).clamp(top, max_h);
    let width = right - left;
    let height = bottom - top;
    if width < 8 || height < 6 {
        return None;
    }

    Some(BackdropPixelRect {
        x: canvas.x + left,
        y: canvas.y + top,
        width,
        height,
    })
}

#[cfg(any(windows, test))]
#[derive(Debug, Clone, Copy)]
struct FPoint {
    x: f32,
    y: f32,
}

#[cfg(any(windows, test))]
fn push_cubic_bezier_gdi_points(
    pts: &mut Vec<GdiPoint>,
    p0: FPoint,
    p1: FPoint,
    p2: FPoint,
    p3: FPoint,
) {
    for i in 0..=CURVE_STEPS {
        let t = i as f32 / CURVE_STEPS as f32;
        let u = 1.0 - t;
        let x =
            u * u * u * p0.x + 3.0 * u * u * t * p1.x + 3.0 * u * t * t * p2.x + t * t * t * p3.x;
        let y =
            u * u * u * p0.y + 3.0 * u * u * t * p1.y + 3.0 * u * t * t * p2.y + t * t * t * p3.y;
        let next = GdiPoint {
            x: x.round() as i32,
            y: y.round() as i32,
        };
        if pts.last().copied() != Some(next) {
            pts.push(next);
        }
    }
}

/// Costruisce il poligono della silhouette **S-Curve continua («liquid wing»)** in coordinate
/// locali `(0, 0, width_px, height_px)` — identica alle equazioni di `src/utils/notchGeometry.ts`,
/// incassata di `0.75px` logici così che il bordo SVG antialiasato copra lo scalino 1px dell'HRGN.
#[cfg(any(windows, test))]
fn build_notch_polygon_local_gdi_points(
    width_px: i32,
    height_px: i32,
    ear_radius_logical: f64,
    bottom_radius_logical: f64,
    scale: f64,
) -> Option<Vec<GdiPoint>> {
    if width_px < 8 || height_px < 6 {
        return None;
    }
    let s = scale.max(0.5) as f32;
    let total_w = width_px as f32;
    let total_h = height_px as f32;
    let h_logical = total_h / s;

    let inset = (0.75 * s).max(0.5);
    let wing_w = ((ear_radius_logical as f32) * s).clamp(2.0, (total_w * 0.35).max(2.0));
    let inner_w = total_w - wing_w * 2.0;
    if inner_w < 8.0 {
        return None;
    }

    let t = ((h_logical - 36.0) / 18.0).clamp(0.0, 1.0);
    let blend = t * t * (3.0 - 2.0 * t);
    let foot_t = ((h_logical - 26.0) / 10.0).clamp(0.0, 1.0);
    let foot_inset_logical = 2.0 + foot_t;
    let wing_h_logical = h_logical * (1.0 - blend) + (h_logical * 0.45).min(28.0) * blend;
    let p2_x_factor = 0.44 * (1.0 - blend).powf(2.2);
    let fi_logical = foot_inset_logical * (1.0 - blend).powf(1.6);

    let bot_r_target_logical = if bottom_radius_logical > 0.0 {
        bottom_radius_logical as f32
    } else {
        28.0
    };
    let inner_w_logical = inner_w / s;
    let max_br_logical = (inner_w_logical * 0.35).min((h_logical - wing_h_logical).max(0.0));
    let active_br_logical = if h_logical > 36.0 {
        (bot_r_target_logical * blend.powf(0.7)).min(max_br_logical)
    } else {
        0.0
    };

    let wing_h = wing_h_logical * s;
    let fi = fi_logical * s;
    let bot_y = (total_h - inset).max(2.0);
    let rx = total_w - wing_w - inset;
    let lx = wing_w + inset;
    let r1x = total_w - wing_w * (0.54 + 0.06 * blend);
    let r2x = rx + wing_w * p2_x_factor;
    let l1x = total_w - r1x;
    let l2x = total_w - r2x;

    let mut pts = Vec::with_capacity((CURVE_STEPS + 1) * 4 + 4);
    pts.push(GdiPoint {
        x: inset.round() as i32,
        y: 0,
    });

    if active_br_logical <= 0.2 {
        let r2y = (wing_h * (1.0 - 0.58 * blend)).min(bot_y);
        let r3x = rx - fi;
        let l3x = total_w - r3x;
        // Ala S-Curve destra (alto → base)
        push_cubic_bezier_gdi_points(
            &mut pts,
            FPoint {
                x: (total_w - inset).max(inset),
                y: 0.0,
            },
            FPoint { x: r1x, y: 0.0 },
            FPoint { x: r2x, y: r2y },
            FPoint { x: r3x, y: bot_y },
        );
        // Ala S-Curve sinistra (base → alto)
        push_cubic_bezier_gdi_points(
            &mut pts,
            FPoint { x: l3x, y: bot_y },
            FPoint { x: l2x, y: r2y },
            FPoint { x: l1x, y: 0.0 },
            FPoint { x: inset, y: 0.0 },
        );
    } else {
        let bi = (active_br_logical * s - inset).max(1.5);
        let kb = bi * 0.68;
        let yv = wing_h.max(bot_y - bi);
        let wall_blend = (1.0 - ((yv - wing_h).max(0.0) / (6.0 * s))).max(0.0);
        let r3x = rx - fi * wall_blend;
        let l3x = total_w - r3x;
        let r2y = (wing_h * (1.0 - 0.58 * blend)).min(yv);
        // Ala superiore destra
        push_cubic_bezier_gdi_points(
            &mut pts,
            FPoint {
                x: (total_w - inset).max(inset),
                y: 0.0,
            },
            FPoint { x: r1x, y: 0.0 },
            FPoint { x: r2x, y: r2y },
            FPoint { x: r3x, y: wing_h },
        );
        // Angolo inferiore destro squircle G2
        push_cubic_bezier_gdi_points(
            &mut pts,
            FPoint { x: r3x, y: yv },
            FPoint { x: r3x, y: yv + kb },
            FPoint {
                x: r3x - bi + kb,
                y: bot_y,
            },
            FPoint {
                x: r3x - bi,
                y: bot_y,
            },
        );
        // Angolo inferiore sinistro squircle G2
        push_cubic_bezier_gdi_points(
            &mut pts,
            FPoint {
                x: lx + bi,
                y: bot_y,
            },
            FPoint {
                x: lx + bi - kb,
                y: bot_y,
            },
            FPoint { x: l3x, y: yv + kb },
            FPoint { x: l3x, y: yv },
        );
        // Ala superiore sinistra
        push_cubic_bezier_gdi_points(
            &mut pts,
            FPoint { x: l3x, y: wing_h },
            FPoint { x: l2x, y: r2y },
            FPoint { x: l1x, y: 0.0 },
            FPoint { x: inset, y: 0.0 },
        );
    }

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
    use super::{
        build_notch_polygon_local_gdi_points, compute_tight_backdrop_rect, update_status,
        BackdropPixelRect, CanvasBoundsPx, GdiPoint, NotchAcrylicStatus, NotchBackdropGeometry,
    };
    use std::ffi::{c_char, c_void};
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
    // Alpha minimo (0x02 in 0xAABBGGRR) usato solo nel fallback Acrylic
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
        fn GetProcAddress(h_module: *mut c_void, lp_proc_name: *const c_char) -> *mut c_void;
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

    /// Attiva prima `ACCENT_ENABLE_BLURBEHIND` (stato 3), che sulle build Win10/11
    /// rispetta meglio `SetWindowRgn` e si ridimensiona senza scatti; ripiega su
    /// `ACCENT_ENABLE_ACRYLICBLURBEHIND` (stato 4) solo se lo stato 3 viene rifiutato.
    unsafe fn enable_dwm_blur(hwnd: HWND) -> Result<(&'static str, &'static str), String> {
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
            return Err("user32.dll non disponibile per Blur DWM".to_string());
        }

        let proc = GetProcAddress(user32, c"SetWindowCompositionAttribute".as_ptr());
        if proc.is_null() {
            return Err(
                "SetWindowCompositionAttribute non disponibile su questa build di Windows"
                    .to_string(),
            );
        }

        let set_wca: SetWindowCompositionAttributeFn =
            std::mem::transmute::<*mut c_void, SetWindowCompositionAttributeFn>(proc);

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
                "Sfocatura Blur nativa DWM (finestra adattata alla barra + HRGN curvo) attiva",
            ));
        }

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
                "Sfocatura Acrylic DWM (fallback su finestra adattata alla barra) attiva",
            ));
        }

        Err("DWM ha rifiutato BlurBehind e Acrylic su questa configurazione".to_string())
    }

    type RegionCacheKey = (i32, i32, i32, i32);

    struct BackdropSyncState {
        last_rect: Option<BackdropPixelRect>,
        last_rgn_key: Option<RegionCacheKey>,
        last_main_hwnd: isize,
        shown: bool,
    }

    unsafe fn apply_local_region(
        hwnd: HWND,
        rect: BackdropPixelRect,
        geom: &NotchBackdropGeometry,
        scale_factor: f64,
        last_rgn_key: &mut Option<RegionCacheKey>,
    ) -> bool {
        let s = scale_factor.max(0.5);
        let key: RegionCacheKey = (
            rect.width,
            rect.height,
            (geom.ear_radius * s).round() as i32,
            (geom.bottom_radius * s).round() as i32,
        );
        if *last_rgn_key == Some(key) {
            return true;
        }

        let Some(pts) = build_notch_polygon_local_gdi_points(
            rect.width,
            rect.height,
            geom.ear_radius,
            geom.bottom_radius,
            scale_factor,
        ) else {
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

        *last_rgn_key = Some(key);
        true
    }

    unsafe fn set_backdrop_bounds(hwnd: HWND, main_hwnd_raw: isize, rect: BackdropPixelRect) {
        let insert_after = if main_hwnd_raw != 0 {
            HWND(main_hwnd_raw as *mut c_void)
        } else {
            HWND(-1isize as *mut c_void) // HWND_TOPMOST
        };
        let _ = SetWindowPos(
            hwnd,
            insert_after,
            rect.x,
            rect.y,
            rect.width,
            rect.height,
            SWP_NOACTIVATE,
        );
    }

    unsafe fn sync_backdrop_window_state(
        hwnd: HWND,
        tf: &WindowTransformCmd,
        geom: Option<NotchBackdropGeometry>,
        fullscreen_hidden: bool,
        st: &mut BackdropSyncState,
    ) -> bool {
        let next_rect = if fullscreen_hidden {
            None
        } else {
            geom.and_then(|g| {
                compute_tight_backdrop_rect(
                    &g,
                    CanvasBoundsPx {
                        x: tf.x_px,
                        y: tf.y_px,
                        width: tf.width_px,
                        height: tf.height_px,
                    },
                    tf.scale_factor,
                )
            })
        };

        let (Some(rect), Some(g)) = (next_rect, geom) else {
            if st.shown {
                let _ = ShowWindow(hwnd, SW_HIDE);
                st.shown = false;
                st.last_rect = None;
            }
            return false;
        };

        let need_move = st.last_rect != Some(rect) || st.last_main_hwnd != tf.main_hwnd_raw;
        let is_growing = st
            .last_rect
            .map(|prev| rect.width > prev.width || rect.height > prev.height)
            .unwrap_or(true);

        if is_growing {
            if need_move {
                set_backdrop_bounds(hwnd, tf.main_hwnd_raw, rect);
                st.last_rect = Some(rect);
                st.last_main_hwnd = tf.main_hwnd_raw;
            }
            if !apply_local_region(hwnd, rect, &g, tf.scale_factor, &mut st.last_rgn_key) {
                if st.shown {
                    let _ = ShowWindow(hwnd, SW_HIDE);
                    st.shown = false;
                }
                return false;
            }
        } else {
            if !apply_local_region(hwnd, rect, &g, tf.scale_factor, &mut st.last_rgn_key) {
                if st.shown {
                    let _ = ShowWindow(hwnd, SW_HIDE);
                    st.shown = false;
                }
                return false;
            }
            if need_move {
                set_backdrop_bounds(hwnd, tf.main_hwnd_raw, rect);
                st.last_rect = Some(rect);
                st.last_main_hwnd = tf.main_hwnd_raw;
            }
        }

        if !st.shown {
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            st.shown = true;
        }
        true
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

            // Creazione nascosta 1×1: verrà dimensionata esattamente alla notch solo quando visible=true
            let Ok(hwnd) = CreateWindowExW(
                WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
                class_name,
                w!("WDI_AcrylicBackdrop"),
                WS_POPUP | WS_DISABLED,
                0,
                0,
                1,
                1,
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

            let (backend_id, active_reason) = match enable_dwm_blur(hwnd) {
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
            let mut fullscreen_hidden = false;
            let mut sync_st = BackdropSyncState {
                last_rect: None,
                last_rgn_key: None,
                last_main_hwnd: 0,
                shown: false,
            };

            let is_active = sync_backdrop_window_state(
                hwnd,
                &cur_tf,
                cur_geom,
                fullscreen_hidden,
                &mut sync_st,
            );
            let mut last_reported_active = is_active;

            update_status(
                app_clone.as_ref(),
                NotchAcrylicStatus {
                    supported: true,
                    active: is_active,
                    backend: backend_id.to_string(),
                    reason: if is_active {
                        active_reason.to_string()
                    } else {
                        "Pronto (barra opaca o completamente trasparente)".to_string()
                    },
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
                    let mut dirty = false;
                    while let Ok(item) = rx.try_recv() {
                        match item {
                            BackdropMsg::Transform(t) => {
                                if (cur_tf.scale_factor - t.scale_factor).abs() > 0.001 {
                                    sync_st.last_rgn_key = None;
                                }
                                cur_tf = t;
                                dirty = true;
                            }
                            BackdropMsg::Geometry(g) => {
                                cur_geom = Some(g);
                                dirty = true;
                            }
                            BackdropMsg::FullscreenHidden(hidden) => {
                                if fullscreen_hidden != hidden {
                                    fullscreen_hidden = hidden;
                                    dirty = true;
                                }
                            }
                        }
                    }

                    if dirty {
                        let active_now = sync_backdrop_window_state(
                            hwnd,
                            &cur_tf,
                            cur_geom,
                            fullscreen_hidden,
                            &mut sync_st,
                        );
                        if active_now != last_reported_active {
                            last_reported_active = active_now;
                            update_status(
                                app_clone.as_ref(),
                                NotchAcrylicStatus {
                                    supported: true,
                                    active: active_now,
                                    backend: backend_id.to_string(),
                                    reason: if active_now {
                                        active_reason.to_string()
                                    } else {
                                        "Pronto (barra opaca o completamente trasparente)"
                                            .to_string()
                                    },
                                },
                            );
                        }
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
                reason: "Blur/Acrylic DWM disponibile solo su Windows".to_string(),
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
    win::sync_transform(
        app,
        main_hwnd_raw,
        x_px,
        y_px,
        width_px,
        height_px,
        scale_factor,
    );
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
    fn computes_tight_screen_rect_and_clamps_to_main_canvas() {
        let canvas = CanvasBoundsPx {
            x: 480,
            y: 0,
            width: 960,
            height: 560,
        };
        let hidden = NotchBackdropGeometry {
            x: 250.0,
            y: 0.0,
            width: 460.0,
            height: 36.0,
            ear_radius: 16.0,
            bottom_radius: 20.0,
            visible: false,
        };
        assert_eq!(compute_tight_backdrop_rect(&hidden, canvas, 1.0), None);

        let collapsed = NotchBackdropGeometry {
            visible: true,
            ..hidden
        };
        assert_eq!(
            compute_tight_backdrop_rect(&collapsed, canvas, 1.0),
            Some(BackdropPixelRect {
                x: 730,
                y: 0,
                width: 460,
                height: 36,
            })
        );

        let clamped_canvas = CanvasBoundsPx {
            x: 240,
            y: 0,
            width: 1440,
            height: 840,
        };
        let dpi_geom = NotchBackdropGeometry {
            x: -2.0,
            y: 0.0,
            width: 400.0,
            height: 36.0,
            ear_radius: 16.0,
            bottom_radius: 20.0,
            visible: true,
        };
        assert_eq!(
            compute_tight_backdrop_rect(&dpi_geom, clamped_canvas, 1.5),
            Some(BackdropPixelRect {
                x: 240,
                y: 0,
                width: 597,
                height: 54,
            })
        );

        let overflow = NotchBackdropGeometry {
            x: 800.0,
            y: 0.0,
            width: 400.0,
            height: 700.0,
            ear_radius: 16.0,
            bottom_radius: 20.0,
            visible: true,
        };
        assert_eq!(
            compute_tight_backdrop_rect(&overflow, canvas, 1.0),
            Some(BackdropPixelRect {
                x: 1280,
                y: 0,
                width: 160,
                height: 560,
            })
        );
    }

    #[test]
    fn builds_closed_scurve_notch_polygon_for_ultra_collapsed_and_expanded() {
        assert!(build_notch_polygon_local_gdi_points(4, 4, 20.0, 0.0, 1.0).is_none());

        // Barra extra-compatta (26px, ala 20px) e normale chiusa (36px, ala 26px)
        let ultra_pts = build_notch_polygon_local_gdi_points(280, 26, 20.0, 0.0, 1.0).unwrap();
        assert!(ultra_pts.len() >= 20);
        assert_eq!(ultra_pts.iter().map(|p| p.y).min().unwrap(), 0);
        assert!((24..=26).contains(&ultra_pts.iter().map(|p| p.y).max().unwrap()));

        let collapsed_pts = build_notch_polygon_local_gdi_points(600, 54, 26.0, 28.0, 1.5).unwrap();
        assert!(collapsed_pts.len() >= 20);
        assert_eq!(collapsed_pts.iter().map(|p| p.y).min().unwrap(), 0);
        assert!(collapsed_pts.iter().map(|p| p.x).min().unwrap() >= 1);
        assert!(collapsed_pts.iter().map(|p| p.x).max().unwrap() <= 599);
        assert!((52..=53).contains(&collapsed_pts.iter().map(|p| p.y).max().unwrap()));

        // Pannello espanso (136px logici a 1.0x)
        let expanded_pts = build_notch_polygon_local_gdi_points(512, 136, 26.0, 28.0, 1.0).unwrap();
        assert!(expanded_pts.len() >= 40);
        assert_eq!(expanded_pts.iter().map(|p| p.y).min().unwrap(), 0);
        assert!((134..=136).contains(&expanded_pts.iter().map(|p| p.y).max().unwrap()));
    }
}
