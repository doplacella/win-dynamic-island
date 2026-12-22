use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

const CURVE_STEPS: usize = 28;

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

#[cfg(any(windows, test))]
#[derive(Debug, Clone, Copy, PartialEq)]
struct FPoint {
    x: f32,
    y: f32,
}

/// Calcola il rettangolo fisico stretto della sola notch (non l'intero canvas 960×560),
/// ritagliato entro i confini della finestra principale.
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
fn push_cubic_bezier_fpoints(
    pts: &mut Vec<FPoint>,
    p0: FPoint,
    p1: FPoint,
    p2: FPoint,
    p3: FPoint,
) {
    for i in 0..=CURVE_STEPS {
        let t = i as f32 / CURVE_STEPS as f32;
        let u = 1.0 - t;
        let next = FPoint {
            x: u * u * u * p0.x
                + 3.0 * u * u * t * p1.x
                + 3.0 * u * t * t * p2.x
                + t * t * t * p3.x,
            y: u * u * u * p0.y
                + 3.0 * u * u * t * p1.y
                + 3.0 * u * t * t * p2.y
                + t * t * t * p3.y,
        };
        if pts
            .last()
            .map(|prev| (prev.x - next.x).abs() < 0.01 && (prev.y - next.y).abs() < 0.01)
            .unwrap_or(false)
        {
            continue;
        }
        pts.push(next);
    }
}

/// Costruisce la silhouette **S-Curve continua («liquid wing»)** in coordinate `f32`
/// locali `(0, 0, width_px, height_px)` — identica alle equazioni di `src/utils/notchGeometry.ts`,
/// con un lieve incasso sub-pixel (`0.35px` logici) così che lo stroke antialiasato dell'SVG
/// copra il bordo esterno della maschera alpha Direct2D senza sbordature.
#[cfg(any(windows, test))]
fn build_notch_polygon_local_fpoints(
    width_px: i32,
    height_px: i32,
    ear_radius_logical: f64,
    bottom_radius_logical: f64,
    scale: f64,
) -> Option<Vec<FPoint>> {
    if width_px < 8 || height_px < 6 {
        return None;
    }
    let s = scale.max(0.5) as f32;
    let total_w = width_px as f32;
    let total_h = height_px as f32;
    let h_logical = total_h / s;

    let inset = (0.35 * s).max(0.25);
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
    let r1x = total_w - wing_w * (0.54 + 0.06 * blend);
    let r2x = rx + wing_w * p2_x_factor;
    let l1x = total_w - r1x;
    let l2x = total_w - r2x;

    let mut pts = Vec::with_capacity((CURVE_STEPS + 1) * 4 + 4);
    pts.push(FPoint { x: inset, y: 0.0 });

    if active_br_logical <= 0.2 {
        let r2y = (wing_h * (1.0 - 0.58 * blend)).min(bot_y);
        let r3x = rx - fi;
        let l3x = total_w - r3x;
        // Ala S-Curve destra (alto → base)
        push_cubic_bezier_fpoints(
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
        push_cubic_bezier_fpoints(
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
        push_cubic_bezier_fpoints(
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
        push_cubic_bezier_fpoints(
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
        // Angolo inferiore sinistro squircle G2 (simmetrico rispetto a r3x - bi)
        push_cubic_bezier_fpoints(
            &mut pts,
            FPoint {
                x: l3x + bi,
                y: bot_y,
            },
            FPoint {
                x: l3x + bi - kb,
                y: bot_y,
            },
            FPoint { x: l3x, y: yv + kb },
            FPoint { x: l3x, y: yv },
        );
        // Ala superiore sinistra
        push_cubic_bezier_fpoints(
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
        build_notch_polygon_local_fpoints, compute_tight_backdrop_rect, update_status,
        BackdropPixelRect, CanvasBoundsPx, NotchAcrylicStatus, NotchBackdropGeometry,
    };
    use std::ffi::c_void;
    use std::sync::{mpsc, Mutex, OnceLock};
    use tauri::AppHandle;
    use windows::core::{w, IUnknown, Interface};
    use windows::Foundation::Numerics::{Matrix3x2, Vector2};
    use windows::Foundation::Size;
    use windows::Graphics::DirectX::{DirectXAlphaMode, DirectXPixelFormat};
    use windows::System::DispatcherQueueController;
    use windows::UI::Composition::Desktop::DesktopWindowTarget;
    use windows::UI::Composition::{
        CompositionBackdropBrush, CompositionDrawingSurface, CompositionGraphicsDevice,
        CompositionMaskBrush, CompositionSurfaceBrush, Compositor, ContainerVisual,
        ICompositionSurface, SpriteVisual,
    };
    use windows::Win32::Foundation::{HINSTANCE, HMODULE, HWND, LPARAM, LRESULT, POINT, WPARAM};
    use windows::Win32::Graphics::Direct2D::Common::{
        D2D1_COLOR_F, D2D1_FIGURE_BEGIN_FILLED, D2D1_FIGURE_END_CLOSED, D2D_POINT_2F,
    };
    use windows::Win32::Graphics::Direct2D::{
        D2D1CreateFactory, ID2D1Brush, ID2D1Device, ID2D1DeviceContext, ID2D1Factory1,
        ID2D1GeometrySink, ID2D1PathGeometry, D2D1_ANTIALIAS_MODE_PER_PRIMITIVE,
        D2D1_FACTORY_TYPE_SINGLE_THREADED,
    };
    use windows::Win32::Graphics::Direct3D::{
        D3D_DRIVER_TYPE_HARDWARE, D3D_DRIVER_TYPE_WARP, D3D_FEATURE_LEVEL_10_0,
        D3D_FEATURE_LEVEL_10_1, D3D_FEATURE_LEVEL_11_0, D3D_FEATURE_LEVEL_11_1,
    };
    use windows::Win32::Graphics::Direct3D11::{
        D3D11CreateDevice, ID3D11Device, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_SDK_VERSION,
    };
    use windows::Win32::Graphics::Dxgi::IDXGIDevice;
    use windows::Win32::System::WinRT::Composition::{
        ICompositionDrawingSurfaceInterop, ICompositorDesktopInterop, ICompositorInterop,
    };
    use windows::Win32::System::WinRT::{
        CreateDispatcherQueueController, DispatcherQueueOptions, RoInitialize, RoUninitialize,
        DQTAT_COM_STA, DQTYPE_THREAD_CURRENT, RO_INIT_SINGLETHREADED,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW,
        PostMessageW, RegisterClassW, SetWindowPos, ShowWindow, TranslateMessage, HMENU, MSG,
        SWP_NOACTIVATE, SW_HIDE, SW_SHOWNOACTIVATE, WM_APP, WNDCLASSW, WS_DISABLED,
        WS_EX_NOACTIVATE, WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
        WS_EX_TRANSPARENT, WS_POPUP,
    };

    const WM_ERASEBKGND_MSG: u32 = 0x0014;
    const WM_MOUSEACTIVATE_MSG: u32 = 0x0021;
    const WM_NCHITTEST_MSG: u32 = 0x0084;
    const WM_NCPAINT_MSG: u32 = 0x0085;
    const WM_NCACTIVATE_MSG: u32 = 0x0086;
    const HTTRANSPARENT_VAL: isize = -1;
    const MA_NOACTIVATE_VAL: isize = 3;
    const WM_APP_PROCESS_QUEUE: u32 = WM_APP + 41;
    const WM_APP_SHUTDOWN: u32 = WM_APP + 42;

    const DWMWA_NCRENDERING_POLICY: u32 = 2;
    const DWMWA_TRANSITIONS_FORCEDISABLED: u32 = 3;
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWA_BORDER_COLOR: u32 = 34;
    const DWMNCRP_DISABLED: i32 = 1;
    const DWMWCP_DONOTROUND: i32 = 1;
    const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;

    #[link(name = "dwmapi")]
    extern "system" {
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

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    struct MaskCacheKey {
        width: i32,
        height: i32,
        ear_px: i32,
        bot_px: i32,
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

    struct CompositionPipeline {
        _dq_controller: DispatcherQueueController,
        _compositor: Compositor,
        _target: DesktopWindowTarget,
        _d3d_device: ID3D11Device,
        d2d_factory: ID2D1Factory1,
        _d2d_device: ID2D1Device,
        gfx_device: CompositionGraphicsDevice,
        root: ContainerVisual,
        blur_visual: SpriteVisual,
        mask_surface: CompositionDrawingSurface,
        mask_surface_brush: CompositionSurfaceBrush,
        _backdrop_brush: CompositionBackdropBrush,
        _mask_brush: CompositionMaskBrush,
        surface_w: i32,
        surface_h: i32,
    }

    struct BackdropSyncState {
        last_rect: Option<BackdropPixelRect>,
        last_mask_key: Option<MaskCacheKey>,
        last_main_hwnd: isize,
        shown: bool,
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
            WM_ERASEBKGND_MSG => LRESULT(1),
            WM_NCACTIVATE_MSG => LRESULT(1),
            WM_NCPAINT_MSG => LRESULT(0),
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    unsafe fn disable_dwm_frame(hwnd: HWND) {
        let nc_disabled: i32 = DWMNCRP_DISABLED;
        let _ = DwmSetWindowAttribute(
            hwnd.0,
            DWMWA_NCRENDERING_POLICY,
            (&nc_disabled as *const i32).cast(),
            std::mem::size_of::<i32>() as u32,
        );
        let no_transitions: i32 = 1;
        let _ = DwmSetWindowAttribute(
            hwnd.0,
            DWMWA_TRANSITIONS_FORCEDISABLED,
            (&no_transitions as *const i32).cast(),
            std::mem::size_of::<i32>() as u32,
        );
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
    }

    unsafe fn create_d3d_device() -> windows::core::Result<ID3D11Device> {
        let levels = [
            D3D_FEATURE_LEVEL_11_1,
            D3D_FEATURE_LEVEL_11_0,
            D3D_FEATURE_LEVEL_10_1,
            D3D_FEATURE_LEVEL_10_0,
        ];

        for driver in [D3D_DRIVER_TYPE_HARDWARE, D3D_DRIVER_TYPE_WARP] {
            let mut dev: Option<ID3D11Device> = None;
            let res = D3D11CreateDevice(
                None,
                driver,
                HMODULE::default(),
                D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                Some(&levels),
                D3D11_SDK_VERSION,
                Some(&mut dev),
                None,
                None,
            );
            if res.is_ok() {
                if let Some(d) = dev {
                    return Ok(d);
                }
            }
        }
        Err(windows::core::Error::from_win32())
    }

    unsafe fn init_composition_pipeline(
        hwnd: HWND,
        width_px: i32,
        height_px: i32,
    ) -> Result<CompositionPipeline, String> {
        let safe_w = width_px.max(8);
        let safe_h = height_px.max(6);

        let dq_opts = DispatcherQueueOptions {
            dwSize: std::mem::size_of::<DispatcherQueueOptions>() as u32,
            threadType: DQTYPE_THREAD_CURRENT,
            apartmentType: DQTAT_COM_STA,
        };
        let dq_controller = CreateDispatcherQueueController(dq_opts)
            .map_err(|e| format!("DispatcherQueue non disponibile: {e}"))?;

        let compositor =
            Compositor::new().map_err(|e| format!("Windows.UI.Composition non disponibile: {e}"))?;

        let desktop_interop: ICompositorDesktopInterop = compositor
            .cast()
            .map_err(|e| format!("ICompositorDesktopInterop non supportato: {e}"))?;
        let target = desktop_interop
            .CreateDesktopWindowTarget(hwnd, false)
            .map_err(|e| format!("CreateDesktopWindowTarget fallito: {e}"))?;

        let d3d_device =
            create_d3d_device().map_err(|e| format!("D3D11CreateDevice fallito: {e}"))?;
        let dxgi_device: IDXGIDevice = d3d_device
            .cast()
            .map_err(|e| format!("Cast IDXGIDevice fallito: {e}"))?;

        let d2d_factory: ID2D1Factory1 =
            D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)
                .map_err(|e| format!("D2D1CreateFactory fallito: {e}"))?;
        let d2d_device = d2d_factory
            .CreateDevice(&dxgi_device)
            .map_err(|e| format!("D2D1 CreateDevice fallito: {e}"))?;
        let d2d_unknown: IUnknown = d2d_device
            .cast()
            .map_err(|e| format!("Cast IUnknown D2D fallito: {e}"))?;

        let comp_interop: ICompositorInterop = compositor
            .cast()
            .map_err(|e| format!("ICompositorInterop non supportato: {e}"))?;
        let gfx_device = comp_interop
            .CreateGraphicsDevice(&d2d_unknown)
            .map_err(|e| format!("CreateGraphicsDevice fallito: {e}"))?;

        let mask_surface = gfx_device
            .CreateDrawingSurface(
                Size {
                    Width: safe_w as f32,
                    Height: safe_h as f32,
                },
                DirectXPixelFormat::B8G8R8A8UIntNormalized,
                DirectXAlphaMode::Premultiplied,
            )
            .map_err(|e| format!("CreateDrawingSurface fallito: {e}"))?;

        let icomp_surface: ICompositionSurface = mask_surface
            .cast()
            .map_err(|e| format!("Cast ICompositionSurface fallito: {e}"))?;
        let mask_surface_brush = compositor
            .CreateSurfaceBrush()
            .map_err(|e| format!("CreateSurfaceBrush fallito: {e}"))?;
        mask_surface_brush
            .SetSurface(&icomp_surface)
            .map_err(|e| format!("SetSurface fallito: {e}"))?;

        let backdrop_brush = compositor
            .CreateHostBackdropBrush()
            .map_err(|e| format!("CreateHostBackdropBrush non supportato: {e}"))?;

        let mask_brush = compositor
            .CreateMaskBrush()
            .map_err(|e| format!("CreateMaskBrush fallito: {e}"))?;
        mask_brush
            .SetSource(&backdrop_brush)
            .map_err(|e| format!("MaskBrush SetSource fallito: {e}"))?;
        mask_brush
            .SetMask(&mask_surface_brush)
            .map_err(|e| format!("MaskBrush SetMask fallito: {e}"))?;

        let root = compositor
            .CreateContainerVisual()
            .map_err(|e| format!("CreateContainerVisual fallito: {e}"))?;
        let init_sz = Vector2 {
            X: safe_w as f32,
            Y: safe_h as f32,
        };
        root.SetSize(init_sz)
            .map_err(|e| format!("root.SetSize fallito: {e}"))?;

        let blur_visual = compositor
            .CreateSpriteVisual()
            .map_err(|e| format!("CreateSpriteVisual fallito: {e}"))?;
        blur_visual
            .SetSize(init_sz)
            .map_err(|e| format!("blur_visual.SetSize fallito: {e}"))?;
        blur_visual
            .SetBrush(&mask_brush)
            .map_err(|e| format!("blur_visual.SetBrush fallito: {e}"))?;

        root.Children()
            .map_err(|e| format!("root.Children fallito: {e}"))?
            .InsertAtTop(&blur_visual)
            .map_err(|e| format!("InsertAtTop fallito: {e}"))?;
        target
            .SetRoot(&root)
            .map_err(|e| format!("target.SetRoot fallito: {e}"))?;

        Ok(CompositionPipeline {
            _dq_controller: dq_controller,
            _compositor: compositor,
            _target: target,
            _d3d_device: d3d_device,
            d2d_factory,
            _d2d_device: d2d_device,
            gfx_device,
            root,
            blur_visual,
            mask_surface,
            mask_surface_brush,
            _backdrop_brush: backdrop_brush,
            _mask_brush: mask_brush,
            surface_w: safe_w,
            surface_h: safe_h,
        })
    }

    fn ensure_surface_size(pipe: &mut CompositionPipeline, width_px: i32, height_px: i32) -> bool {
        let safe_w = width_px.max(8);
        let safe_h = height_px.max(6);
        if pipe.surface_w == safe_w && pipe.surface_h == safe_h {
            return false;
        }
        let Ok(new_surface) = pipe.gfx_device.CreateDrawingSurface(
            Size {
                Width: safe_w as f32,
                Height: safe_h as f32,
            },
            DirectXPixelFormat::B8G8R8A8UIntNormalized,
            DirectXAlphaMode::Premultiplied,
        ) else {
            return false;
        };
        let Ok(icomp) = new_surface.cast::<ICompositionSurface>() else {
            return false;
        };
        if pipe.mask_surface_brush.SetSurface(&icomp).is_ok() {
            let sz = Vector2 {
                X: safe_w as f32,
                Y: safe_h as f32,
            };
            let _ = pipe.root.SetSize(sz);
            let _ = pipe.blur_visual.SetSize(sz);
            pipe.mask_surface = new_surface;
            pipe.surface_w = safe_w;
            pipe.surface_h = safe_h;
            return true;
        }
        false
    }

    unsafe fn redraw_alpha_mask(
        pipe: &CompositionPipeline,
        rect: BackdropPixelRect,
        geom: &NotchBackdropGeometry,
        scale_factor: f64,
        last_mask_key: &mut Option<MaskCacheKey>,
    ) -> bool {
        let s = scale_factor.max(0.5);
        let key = MaskCacheKey {
            width: rect.width,
            height: rect.height,
            ear_px: (geom.ear_radius * s).round() as i32,
            bot_px: (geom.bottom_radius * s).round() as i32,
        };
        if *last_mask_key == Some(key) {
            return true;
        }

        let Some(fpts) = build_notch_polygon_local_fpoints(
            rect.width,
            rect.height,
            geom.ear_radius,
            geom.bottom_radius,
            scale_factor,
        ) else {
            return false;
        };

        let d2d_pts: Vec<D2D_POINT_2F> =
            fpts.into_iter().map(|p| D2D_POINT_2F { x: p.x, y: p.y }).collect();
        if d2d_pts.len() < 3 {
            return false;
        }

        let Ok(path_geom): windows::core::Result<ID2D1PathGeometry> =
            pipe.d2d_factory.CreatePathGeometry()
        else {
            return false;
        };
        let Ok(sink): windows::core::Result<ID2D1GeometrySink> = path_geom.Open() else {
            return false;
        };
        sink.BeginFigure(d2d_pts[0], D2D1_FIGURE_BEGIN_FILLED);
        sink.AddLines(&d2d_pts[1..]);
        sink.EndFigure(D2D1_FIGURE_END_CLOSED);
        if sink.Close().is_err() {
            return false;
        }

        let Ok(interop): windows::core::Result<ICompositionDrawingSurfaceInterop> =
            pipe.mask_surface.cast()
        else {
            return false;
        };
        let mut offset = POINT::default();
        let Ok(dc): windows::core::Result<ID2D1DeviceContext> =
            interop.BeginDraw(None, &mut offset)
        else {
            return false;
        };

        let transform = Matrix3x2 {
            M11: 1.0,
            M12: 0.0,
            M21: 0.0,
            M22: 1.0,
            M31: offset.x as f32,
            M32: offset.y as f32,
        };
        dc.SetTransform(&transform);
        dc.SetAntialiasMode(D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
        dc.Clear(Some(&D2D1_COLOR_F {
            r: 0.0,
            g: 0.0,
            b: 0.0,
            a: 0.0,
        }));

        let drew_ok = match dc.CreateSolidColorBrush(
            &D2D1_COLOR_F {
                r: 1.0,
                g: 1.0,
                b: 1.0,
                a: 1.0,
            },
            None,
        ) {
            Ok(white_brush) => {
                dc.FillGeometry(&path_geom, &white_brush, None::<&ID2D1Brush>);
                true
            }
            Err(_) => false,
        };

        let ended_ok = interop.EndDraw().is_ok();
        if drew_ok && ended_ok {
            *last_mask_key = Some(key);
            true
        } else {
            false
        }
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
        pipe: &mut CompositionPipeline,
        tf: &WindowTransformCmd,
        geom: Option<NotchBackdropGeometry>,
        fullscreen_hidden: bool,
        st: &mut BackdropSyncState,
        force_zorder: bool,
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

        let need_move =
            force_zorder || st.last_rect != Some(rect) || st.last_main_hwnd != tf.main_hwnd_raw;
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
            if ensure_surface_size(pipe, rect.width, rect.height) {
                st.last_mask_key = None;
            }
            if !redraw_alpha_mask(pipe, rect, &g, tf.scale_factor, &mut st.last_mask_key) {
                if st.shown {
                    let _ = ShowWindow(hwnd, SW_HIDE);
                    st.shown = false;
                }
                return false;
            }
        } else {
            if ensure_surface_size(pipe, rect.width, rect.height) {
                st.last_mask_key = None;
            }
            if !redraw_alpha_mask(pipe, rect, &g, tf.scale_factor, &mut st.last_mask_key) {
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

        if let Ok(guard) = handle_cell().lock() {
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
            let _ = RoInitialize(RO_INIT_SINGLETHREADED);

            let class_name = w!("WinDynamicIslandAcrylicBackdrop");
            let wc = WNDCLASSW {
                lpfnWndProc: Some(backdrop_wndproc),
                hInstance: HINSTANCE(std::ptr::null_mut()),
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassW(&wc);

            // WS_EX_NOREDIRECTIONBITMAP impedisce qualsiasi sfondo GDI nero dietro gli angoli curvi
            let Ok(hwnd) = CreateWindowExW(
                WS_EX_NOREDIRECTIONBITMAP
                    | WS_EX_TRANSPARENT
                    | WS_EX_TOOLWINDOW
                    | WS_EX_NOACTIVATE
                    | WS_EX_TOPMOST,
                class_name,
                w!("WDI_AcrylicBackdrop"),
                WS_POPUP | WS_DISABLED,
                0,
                0,
                8,
                6,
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
                        reason: "Impossibile creare la finestra DirectComposition Win32"
                            .to_string(),
                    },
                );
                RoUninitialize();
                return;
            };

            disable_dwm_frame(hwnd);

            let mut pipe = match init_composition_pipeline(hwnd, 8, 6) {
                Ok(p) => p,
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
                    RoUninitialize();
                    return;
                }
            };

            if let Ok(mut guard) = handle_cell().lock() {
                *guard = Some(BackdropSenderHandle {
                    tx,
                    hwnd_raw: hwnd.0 as isize,
                });
            }

            let active_reason = "DirectComposition (HostBackdropBrush + maschera alpha Direct2D antialiasata)";
            let mut cur_tf = initial_cmd;
            let mut cur_geom: Option<NotchBackdropGeometry> =
                pending_geom_cell().lock().ok().and_then(|mut g| g.take());
            let mut fullscreen_hidden = false;
            let mut sync_st = BackdropSyncState {
                last_rect: None,
                last_mask_key: None,
                last_main_hwnd: 0,
                shown: false,
            };

            let is_active = sync_backdrop_window_state(
                hwnd,
                &mut pipe,
                &cur_tf,
                cur_geom,
                fullscreen_hidden,
                &mut sync_st,
                true,
            );
            let mut last_reported_active = is_active;

            update_status(
                app_clone.as_ref(),
                NotchAcrylicStatus {
                    supported: true,
                    active: is_active,
                    backend: "directcomposition".to_string(),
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
                    let mut force_zorder = false;
                    while let Ok(item) = rx.try_recv() {
                        match item {
                            BackdropMsg::Transform(t) => {
                                if (cur_tf.scale_factor - t.scale_factor).abs() > 0.001 {
                                    sync_st.last_mask_key = None;
                                }
                                cur_tf = t;
                                force_zorder = true;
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
                            &mut pipe,
                            &cur_tf,
                            cur_geom,
                            fullscreen_hidden,
                            &mut sync_st,
                            force_zorder,
                        );
                        if active_now != last_reported_active {
                            last_reported_active = active_now;
                            update_status(
                                app_clone.as_ref(),
                                NotchAcrylicStatus {
                                    supported: true,
                                    active: active_now,
                                    backend: "directcomposition".to_string(),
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

            if let Ok(mut guard) = handle_cell().lock() {
                *guard = None;
            }
            drop(pipe);
            let _ = DestroyWindow(hwnd);
            RoUninitialize();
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
                reason: "DirectComposition disponibile solo su Windows".to_string(),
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
        assert!(build_notch_polygon_local_fpoints(4, 4, 20.0, 0.0, 1.0).is_none());

        // Barra extra-compatta (26px, ala 20px) e normale chiusa (36px, ala 26px)
        let ultra_pts = build_notch_polygon_local_fpoints(280, 26, 20.0, 0.0, 1.0).unwrap();
        assert!(ultra_pts.len() >= 20);
        let ultra_min_y = ultra_pts.iter().map(|p| p.y).fold(f32::INFINITY, f32::min);
        let ultra_max_y = ultra_pts.iter().map(|p| p.y).fold(f32::NEG_INFINITY, f32::max);
        assert_eq!(ultra_min_y, 0.0);
        assert!((25.0..=26.0).contains(&ultra_max_y));

        let collapsed_pts = build_notch_polygon_local_fpoints(600, 54, 26.0, 28.0, 1.5).unwrap();
        assert!(collapsed_pts.len() >= 20);
        let c_min_x = collapsed_pts.iter().map(|p| p.x).fold(f32::INFINITY, f32::min);
        let c_max_x = collapsed_pts.iter().map(|p| p.x).fold(f32::NEG_INFINITY, f32::max);
        let c_min_y = collapsed_pts.iter().map(|p| p.y).fold(f32::INFINITY, f32::min);
        let c_max_y = collapsed_pts.iter().map(|p| p.y).fold(f32::NEG_INFINITY, f32::max);
        assert_eq!(c_min_y, 0.0);
        assert!(c_min_x >= 0.25);
        assert!(c_max_x <= 599.75);
        assert!((53.0..=54.0).contains(&c_max_y));

        // Pannello espanso (136px logici a 1.0x)
        let expanded_pts = build_notch_polygon_local_fpoints(512, 136, 26.0, 28.0, 1.0).unwrap();
        assert!(expanded_pts.len() >= 40);
        let e_min_y = expanded_pts.iter().map(|p| p.y).fold(f32::INFINITY, f32::min);
        let e_max_y = expanded_pts.iter().map(|p| p.y).fold(f32::NEG_INFINITY, f32::max);
        assert_eq!(e_min_y, 0.0);
        assert!((135.0..=136.0).contains(&e_max_y));
    }
}
