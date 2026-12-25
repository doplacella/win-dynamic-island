use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

const CURVE_STEPS: usize = 12;

#[cfg(any(windows, test))]
fn compute_blur_sigma_px(scale_factor: f64) -> f32 {
    let s = if scale_factor.is_finite() {
        scale_factor.max(0.5) as f32
    } else {
        1.0
    };
    (10.0 * s).clamp(6.0, 26.0)
}

/// Normalizza l'opacità richiesta dal frontend in `[0.0, 1.0]` (`None` → `1.0` retrocompatibile).
#[cfg(any(windows, test))]
fn compute_backdrop_visual_opacity(opacity: Option<f64>) -> f32 {
    match opacity {
        Some(v) if v.is_finite() => v.clamp(0.0, 1.0) as f32,
        _ => 1.0,
    }
}

/// Scala il raggio GaussianBlur GPU in base a DPI e opacità quantizzata (passi da 5%):
/// evita ricreazioni continue del brush durante il trascinamento dello slider ma rende
/// la riduzione della sfocatura graduale anche sui driver meno sensibili a `Visual::SetOpacity`.
#[cfg(any(windows, test))]
fn compute_effective_blur_sigma_px(scale_factor: f64, opacity: Option<f64>) -> f32 {
    let base = compute_blur_sigma_px(scale_factor);
    let op = compute_backdrop_visual_opacity(opacity);
    let q_op = (op * 20.0).round() / 20.0;
    let factor = (0.10 + 0.90 * q_op).clamp(0.10, 1.0);
    (base * factor).max(1.0)
}

#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NotchBackdropGeometry {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub ear_radius: f64,
    pub bottom_radius: f64,
    #[serde(default)]
    pub opacity: Option<f64>,
    #[serde(default)]
    pub fade_in: Option<bool>,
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

/// Calcola il rettangolo fisico stretto della sola notch nello spazio locale del canvas
/// `(0, 0, canvas_w, canvas_h)` per posizionare `blur_visual` in DirectComposition senza
/// ridimensionare l'HWND Win32 durante le animazioni.
#[cfg(any(windows, test))]
fn compute_local_backdrop_rect(
    geom: &NotchBackdropGeometry,
    canvas_w: i32,
    canvas_h: i32,
    scale_factor: f64,
) -> Option<BackdropPixelRect> {
    compute_tight_backdrop_rect(
        geom,
        CanvasBoundsPx {
            x: 0,
            y: 0,
            width: canvas_w,
            height: canvas_h,
        },
        scale_factor,
    )
}

/// Determina l'altezza dell'HWND `WDI_AcrylicBackdrop`: resta ridotta alla sola barra
/// quando i pannelli sono chiusi a riposo (così sotto la barra non esiste neppure l'HWND),
/// si espande una sola volta all'altezza del canvas all'apertura e torna compatta solo
/// dopo il debounce idle (`allow_idle_shrink`) per evitare `SetWindowPos` durante le animazioni.
#[cfg(any(windows, test))]
fn compute_backdrop_hwnd_rect(
    canvas: BackdropPixelRect,
    local_rect: BackdropPixelRect,
    scale_factor: f64,
    allow_idle_shrink: bool,
) -> (BackdropPixelRect, bool) {
    let s = if scale_factor.is_finite() {
        scale_factor.max(0.5)
    } else {
        1.0
    };
    let safe_w = canvas.width.max(8);
    let safe_h = canvas.height.max(6);
    let collapsed_thresh = (38.0 * s).round() as i32;
    let is_collapsed = local_rect.height <= collapsed_thresh;
    let bar_bottom = local_rect
        .y
        .saturating_add(local_rect.height)
        .clamp(6, safe_h);
    let hwnd_h = if is_collapsed && allow_idle_shrink {
        bar_bottom
    } else {
        safe_h
    };
    (
        BackdropPixelRect {
            x: canvas.x,
            y: canvas.y,
            width: safe_w,
            height: hwnd_h,
        },
        is_collapsed,
    )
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
/// copra il bordo esterno della clip geometrica GPU senza sbordature.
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
        build_notch_polygon_local_fpoints, compute_backdrop_hwnd_rect,
        compute_backdrop_visual_opacity, compute_effective_blur_sigma_px,
        compute_local_backdrop_rect, update_status, BackdropPixelRect, NotchAcrylicStatus,
        NotchBackdropGeometry,
    };
    use std::ffi::c_void;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::{mpsc, Mutex, OnceLock};
    use tauri::AppHandle;
    use windows::core::{implement, w, Interface, HSTRING};
    use windows::Foundation::Numerics::{Vector2, Vector3};
    use windows::Foundation::{IPropertyValue, PropertyValue};
    use windows::Graphics::Effects::{
        IGraphicsEffect, IGraphicsEffectSource, IGraphicsEffectSource_Impl, IGraphicsEffect_Impl,
    };
    use windows::Graphics::{IGeometrySource2D, IGeometrySource2D_Impl};
    use windows::System::DispatcherQueueController;
    use windows::Win32::Foundation::{E_INVALIDARG, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::Graphics::Direct2D::Common::{
        D2D1_FIGURE_BEGIN_FILLED, D2D1_FIGURE_END_CLOSED, D2D_POINT_2F,
    };
    use windows::Win32::Graphics::Direct2D::{
        CLSID_D2D1GaussianBlur, D2D1CreateFactory, ID2D1Factory, ID2D1Geometry, ID2D1GeometrySink,
        ID2D1PathGeometry, D2D1_FACTORY_TYPE_MULTI_THREADED,
    };
    use windows::Win32::System::WinRT::Composition::ICompositorDesktopInterop;
    use windows::Win32::System::WinRT::Graphics::Direct2D::{
        IGeometrySource2DInterop, IGeometrySource2DInterop_Impl, IGraphicsEffectD2D1Interop,
        IGraphicsEffectD2D1Interop_Impl, GRAPHICS_EFFECT_PROPERTY_MAPPING,
        GRAPHICS_EFFECT_PROPERTY_MAPPING_DIRECT,
    };
    use windows::Win32::System::WinRT::{
        CreateDispatcherQueueController, DispatcherQueueOptions, RoInitialize, RoUninitialize,
        DQTAT_COM_STA, DQTYPE_THREAD_CURRENT, RO_INIT_SINGLETHREADED,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW,
        PostMessageW, RegisterClassW, SetWindowPos, ShowWindow, TranslateMessage, HMENU, MSG,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SW_HIDE, SW_SHOWNOACTIVATE, WM_APP, WNDCLASSW,
        WS_DISABLED, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW,
        WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
    };
    use windows::UI::Composition::Desktop::DesktopWindowTarget;
    use windows::UI::Composition::{
        CompositionBackdropBrush, CompositionBrush, CompositionClip, CompositionEffectBrush,
        CompositionEffectSourceParameter, CompositionGeometricClip, CompositionGeometry,
        CompositionPath, CompositionPathGeometry, Compositor, ContainerVisual, SpriteVisual,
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

    // Indici proprietà e valori enum standard di D2D1GaussianBlur
    const GAUSSIAN_BLUR_PROP_STD_DEV: u32 = 0;
    const GAUSSIAN_BLUR_PROP_OPTIMIZATION: u32 = 1;
    const GAUSSIAN_BLUR_PROP_BORDER_MODE: u32 = 2;
    const GAUSSIAN_BLUR_OPT_SPEED: u32 = 0;
    const BORDER_MODE_HARD: u32 = 1;
    const FADE_IN_STEPS: [f32; 6] = [0.16, 0.36, 0.56, 0.76, 0.90, 1.00];
    const FADE_IN_STEP_MS: u64 = 18;

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(
            hwnd: *mut c_void,
            dw_attribute: u32,
            pv_attribute: *const c_void,
            cb_attribute: u32,
        ) -> i32;
    }

    unsafe fn build_d2d_geometry(
        factory: &ID2D1Factory,
        pts: &[D2D_POINT_2F],
    ) -> windows_core::Result<ID2D1Geometry> {
        let Some((&first, rest)) = pts.split_first() else {
            return Err(windows_core::Error::from(E_INVALIDARG));
        };
        if rest.len() < 2 {
            return Err(windows_core::Error::from(E_INVALIDARG));
        }
        let path_geom: ID2D1PathGeometry = factory.CreatePathGeometry()?;
        let sink: ID2D1GeometrySink = path_geom.Open()?;
        sink.BeginFigure(first, D2D1_FIGURE_BEGIN_FILLED);
        sink.AddLines(rest);
        sink.EndFigure(D2D1_FIGURE_END_CLOSED);
        sink.Close()?;
        path_geom.cast()
    }

    #[implement(IGeometrySource2D, IGeometrySource2DInterop)]
    struct D2DGeometrySource {
        factory: ID2D1Factory,
        points: Vec<D2D_POINT_2F>,
    }

    impl IGeometrySource2D_Impl for D2DGeometrySource_Impl {}

    impl IGeometrySource2DInterop_Impl for D2DGeometrySource_Impl {
        fn GetGeometry(&self) -> windows_core::Result<ID2D1Geometry> {
            unsafe { build_d2d_geometry(&self.factory, &self.points) }
        }

        fn TryGetGeometryUsingFactory(
            &self,
            factory: Option<&ID2D1Factory>,
        ) -> windows_core::Result<ID2D1Geometry> {
            unsafe {
                if let Some(target_factory) = factory {
                    build_d2d_geometry(target_factory, &self.points)
                } else {
                    build_d2d_geometry(&self.factory, &self.points)
                }
            }
        }
    }

    #[implement(IGraphicsEffect, IGraphicsEffectD2D1Interop)]
    struct GaussianBlurEffect {
        blur_amount: f32,
        source: IGraphicsEffectSource,
    }

    impl IGraphicsEffectSource_Impl for GaussianBlurEffect_Impl {}

    impl IGraphicsEffect_Impl for GaussianBlurEffect_Impl {
        fn Name(&self) -> windows_core::Result<HSTRING> {
            Ok(HSTRING::from("WdiGaussianBlur"))
        }

        fn SetName(&self, _name: &HSTRING) -> windows_core::Result<()> {
            Ok(())
        }
    }

    impl IGraphicsEffectD2D1Interop_Impl for GaussianBlurEffect_Impl {
        fn GetEffectId(&self) -> windows_core::Result<windows_core::GUID> {
            Ok(CLSID_D2D1GaussianBlur)
        }

        fn GetNamedPropertyMapping(
            &self,
            name: &windows_core::PCWSTR,
            index: *mut u32,
            mapping: *mut GRAPHICS_EFFECT_PROPERTY_MAPPING,
        ) -> windows_core::Result<()> {
            unsafe {
                if index.is_null() || mapping.is_null() {
                    return Err(windows_core::Error::from(E_INVALIDARG));
                }
                let prop = name
                    .to_string()
                    .map_err(|_| windows_core::Error::from(E_INVALIDARG))?;
                if prop == "BlurAmount" {
                    *index = GAUSSIAN_BLUR_PROP_STD_DEV;
                    *mapping = GRAPHICS_EFFECT_PROPERTY_MAPPING_DIRECT;
                    Ok(())
                } else {
                    Err(windows_core::Error::from(E_INVALIDARG))
                }
            }
        }

        fn GetPropertyCount(&self) -> windows_core::Result<u32> {
            Ok(3)
        }

        fn GetProperty(&self, index: u32) -> windows_core::Result<IPropertyValue> {
            match index {
                GAUSSIAN_BLUR_PROP_STD_DEV => PropertyValue::CreateSingle(self.blur_amount)?.cast(),
                GAUSSIAN_BLUR_PROP_OPTIMIZATION => {
                    PropertyValue::CreateUInt32(GAUSSIAN_BLUR_OPT_SPEED)?.cast()
                }
                GAUSSIAN_BLUR_PROP_BORDER_MODE => {
                    PropertyValue::CreateUInt32(BORDER_MODE_HARD)?.cast()
                }
                _ => Err(windows_core::Error::from(E_INVALIDARG)),
            }
        }

        fn GetSource(&self, index: u32) -> windows_core::Result<IGraphicsEffectSource> {
            if index == 0 {
                Ok(self.source.clone())
            } else {
                Err(windows_core::Error::from(E_INVALIDARG))
            }
        }

        fn GetSourceCount(&self) -> windows_core::Result<u32> {
            Ok(1)
        }
    }

    fn create_gaussian_blur_brush(
        compositor: &Compositor,
        backdrop_brush: &CompositionBackdropBrush,
        scale_factor: f64,
        opacity: Option<f64>,
    ) -> Result<(CompositionEffectBrush, f32), String> {
        let param_name = HSTRING::from("Backdrop");
        let source_param = CompositionEffectSourceParameter::Create(&param_name)
            .map_err(|e| format!("CompositionEffectSourceParameter fallito: {e}"))?;
        let source: IGraphicsEffectSource = source_param
            .cast()
            .map_err(|e| format!("Cast IGraphicsEffectSource fallito: {e}"))?;
        let sigma = compute_effective_blur_sigma_px(scale_factor, opacity);
        let effect: IGraphicsEffect = GaussianBlurEffect {
            blur_amount: sigma,
            source,
        }
        .into();

        let factory = compositor
            .CreateEffectFactory(&effect)
            .map_err(|e| format!("CreateEffectFactory fallito: {e}"))?;
        let effect_brush = factory
            .CreateBrush()
            .map_err(|e| format!("EffectFactory CreateBrush fallito: {e}"))?;
        let base_backdrop: CompositionBrush = backdrop_brush
            .cast()
            .map_err(|e| format!("Cast HostBackdropBrush fallito: {e}"))?;
        effect_brush
            .SetSourceParameter(&param_name, &base_backdrop)
            .map_err(|e| format!("SetSourceParameter fallito: {e}"))?;

        Ok((effect_brush, sigma))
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
    struct ClipCacheKey {
        width: i32,
        height: i32,
        ear_px: i32,
        bot_px: i32,
    }

    enum BackdropMsg {
        Transform(WindowTransformCmd),
        Geometry(NotchBackdropGeometry),
        FullscreenHidden(bool),
        IdleShrink(u64),
        FadeStep(u64, f32),
    }

    struct BackdropSenderHandle {
        tx: mpsc::Sender<BackdropMsg>,
        hwnd_raw: isize,
    }

    struct CompositionPipeline {
        _dq_controller: DispatcherQueueController,
        compositor: Compositor,
        _target: DesktopWindowTarget,
        d2d_factory: ID2D1Factory,
        root: ContainerVisual,
        blur_visual: SpriteVisual,
        path_geometry: CompositionPathGeometry,
        _clip: CompositionGeometricClip,
        backdrop_brush: CompositionBackdropBrush,
        _effect_brush: Option<CompositionEffectBrush>,
        blur_sigma_px: f32,
        blur_active: bool,
        last_visual_opacity: f32,
        root_w: i32,
        root_h: i32,
        visual_x: i32,
        visual_y: i32,
        visual_w: i32,
        visual_h: i32,
    }

    struct BackdropSyncState {
        last_hwnd_rect: Option<BackdropPixelRect>,
        last_clip_key: Option<ClipCacheKey>,
        last_main_hwnd: isize,
        shown: bool,
        hwnd_expanded: bool,
        idle_shrink_gen: u64,
        shrink_scheduled: bool,
        idle_shrink_ready: bool,
        fade_target_op: f32,
        fade_active: bool,
    }

    static BACKDROP_HANDLE: OnceLock<Mutex<Option<BackdropSenderHandle>>> = OnceLock::new();
    static PENDING_GEOM: OnceLock<Mutex<Option<NotchBackdropGeometry>>> = OnceLock::new();
    static FADE_GEN: AtomicU64 = AtomicU64::new(0);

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

    unsafe fn init_composition_pipeline(
        hwnd: HWND,
        width_px: i32,
        height_px: i32,
        scale_factor: f64,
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

        let compositor = Compositor::new()
            .map_err(|e| format!("Windows.UI.Composition non disponibile: {e}"))?;

        let desktop_interop: ICompositorDesktopInterop = compositor
            .cast()
            .map_err(|e| format!("ICompositorDesktopInterop non supportato: {e}"))?;
        let target = desktop_interop
            .CreateDesktopWindowTarget(hwnd, false)
            .map_err(|e| format!("CreateDesktopWindowTarget fallito: {e}"))?;

        let d2d_factory: ID2D1Factory = D2D1CreateFactory(D2D1_FACTORY_TYPE_MULTI_THREADED, None)
            .map_err(|e| format!("D2D1CreateFactory fallito: {e}"))?;

        let backdrop_brush = compositor
            .CreateHostBackdropBrush()
            .map_err(|e| format!("CreateHostBackdropBrush non supportato: {e}"))?;
        let (base_brush, effect_brush_opt, blur_sigma_px, blur_active): (
            CompositionBrush,
            Option<CompositionEffectBrush>,
            f32,
            bool,
        ) = match create_gaussian_blur_brush(&compositor, &backdrop_brush, scale_factor, None) {
            Ok((eff_brush, sigma)) => match eff_brush.cast::<CompositionBrush>() {
                Ok(casted) => (casted, Some(eff_brush), sigma, true),
                Err(_) => {
                    let plain = backdrop_brush
                        .cast()
                        .map_err(|e| format!("Cast CompositionBrush fallito: {e}"))?;
                    (plain, None, 0.0, false)
                }
            },
            Err(_) => {
                // Ripiego pulito su HostBackdropBrush diretto se la GPU/driver rifiuta GaussianBlur
                let plain = backdrop_brush
                    .cast()
                    .map_err(|e| format!("Cast CompositionBrush fallito: {e}"))?;
                (plain, None, 0.0, false)
            }
        };

        let path_geometry = compositor
            .CreatePathGeometry()
            .map_err(|e| format!("CreatePathGeometry fallito: {e}"))?;
        let base_geometry: CompositionGeometry = path_geometry
            .cast()
            .map_err(|e| format!("Cast CompositionGeometry fallito: {e}"))?;

        let clip = compositor
            .CreateGeometricClip()
            .map_err(|e| format!("CreateGeometricClip non supportato: {e}"))?;
        clip.SetGeometry(&base_geometry)
            .map_err(|e| format!("GeometricClip SetGeometry fallito: {e}"))?;
        let base_clip: CompositionClip = clip
            .cast()
            .map_err(|e| format!("Cast CompositionClip fallito: {e}"))?;

        let root = compositor
            .CreateContainerVisual()
            .map_err(|e| format!("CreateContainerVisual fallito: {e}"))?;
        let init_sz = Vector2 {
            X: safe_w as f32,
            Y: safe_h as f32,
        };
        root.SetSize(init_sz)
            .map_err(|e| format!("root.SetSize fallito: {e}"))?;

        // SpriteVisual diretto con HostBackdropBrush + CompositionGeometricClip antialiasata
        // (evita CompositionMaskBrush, che rifiuta CompositionBackdropBrush con E_INVALIDARG 0x80070057)
        let blur_visual = compositor
            .CreateSpriteVisual()
            .map_err(|e| format!("CreateSpriteVisual fallito: {e}"))?;
        blur_visual
            .SetSize(init_sz)
            .map_err(|e| format!("blur_visual.SetSize fallito: {e}"))?;
        blur_visual
            .SetBrush(&base_brush)
            .map_err(|e| format!("blur_visual.SetBrush fallito: {e}"))?;
        blur_visual
            .SetClip(&base_clip)
            .map_err(|e| format!("blur_visual.SetClip fallito: {e}"))?;

        root.Children()
            .map_err(|e| format!("root.Children fallito: {e}"))?
            .InsertAtTop(&blur_visual)
            .map_err(|e| format!("InsertAtTop fallito: {e}"))?;
        target
            .SetRoot(&root)
            .map_err(|e| format!("target.SetRoot fallito: {e}"))?;

        Ok(CompositionPipeline {
            _dq_controller: dq_controller,
            compositor,
            _target: target,
            d2d_factory,
            root,
            blur_visual,
            path_geometry,
            _clip: clip,
            backdrop_brush,
            _effect_brush: effect_brush_opt,
            blur_sigma_px,
            blur_active,
            last_visual_opacity: 1.0,
            root_w: safe_w,
            root_h: safe_h,
            visual_x: 0,
            visual_y: 0,
            visual_w: safe_w,
            visual_h: safe_h,
        })
    }

    fn refresh_blur_brush(pipe: &mut CompositionPipeline, scale_factor: f64, opacity: Option<f64>) {
        let next_sigma = compute_effective_blur_sigma_px(scale_factor, opacity);
        if pipe.blur_active && (pipe.blur_sigma_px - next_sigma).abs() < 0.35 {
            return;
        }
        if let Ok((eff_brush, sigma)) = create_gaussian_blur_brush(
            &pipe.compositor,
            &pipe.backdrop_brush,
            scale_factor,
            opacity,
        ) {
            if let Ok(casted) = eff_brush.cast::<CompositionBrush>() {
                if pipe.blur_visual.SetBrush(&casted).is_ok() {
                    pipe._effect_brush = Some(eff_brush);
                    pipe.blur_sigma_px = sigma;
                    pipe.blur_active = true;
                }
            }
        }
    }

    fn ensure_root_size(pipe: &mut CompositionPipeline, width_px: i32, height_px: i32) {
        let safe_w = width_px.max(8);
        let safe_h = height_px.max(6);
        if pipe.root_w == safe_w && pipe.root_h == safe_h {
            return;
        }
        let sz = Vector2 {
            X: safe_w as f32,
            Y: safe_h as f32,
        };
        let _ = pipe.root.SetSize(sz);
        pipe.root_w = safe_w;
        pipe.root_h = safe_h;
    }

    fn ensure_blur_visual_rect(pipe: &mut CompositionPipeline, rect: BackdropPixelRect) {
        let safe_w = rect.width.max(8);
        let safe_h = rect.height.max(6);
        if pipe.visual_x != rect.x || pipe.visual_y != rect.y {
            let off = Vector3 {
                X: rect.x as f32,
                Y: rect.y as f32,
                Z: 0.0,
            };
            let _ = pipe.blur_visual.SetOffset(off);
            pipe.visual_x = rect.x;
            pipe.visual_y = rect.y;
        }
        if pipe.visual_w != safe_w || pipe.visual_h != safe_h {
            let sz = Vector2 {
                X: safe_w as f32,
                Y: safe_h as f32,
            };
            let _ = pipe.blur_visual.SetSize(sz);
            pipe.visual_w = safe_w;
            pipe.visual_h = safe_h;
        }
    }

    fn update_geometric_clip(
        pipe: &CompositionPipeline,
        rect: BackdropPixelRect,
        geom: &NotchBackdropGeometry,
        scale_factor: f64,
        last_clip_key: &mut Option<ClipCacheKey>,
    ) -> bool {
        let s = scale_factor.max(0.5);
        let key = ClipCacheKey {
            width: rect.width,
            height: rect.height,
            ear_px: (geom.ear_radius * s).round() as i32,
            bot_px: (geom.bottom_radius * s).round() as i32,
        };
        if *last_clip_key == Some(key) {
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

        let d2d_pts: Vec<D2D_POINT_2F> = fpts
            .into_iter()
            .map(|p| D2D_POINT_2F { x: p.x, y: p.y })
            .collect();
        if d2d_pts.len() < 3 {
            return false;
        }

        let source: IGeometrySource2D = D2DGeometrySource {
            factory: pipe.d2d_factory.clone(),
            points: d2d_pts,
        }
        .into();

        let Ok(comp_path) = CompositionPath::Create(&source) else {
            return false;
        };
        if pipe.path_geometry.SetPath(&comp_path).is_ok() {
            *last_clip_key = Some(key);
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

    fn schedule_idle_shrink(shrink_gen: u64) {
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(260));
            if let Ok(guard) = handle_cell().lock() {
                if let Some(h) = guard.as_ref() {
                    let _ = h.tx.send(BackdropMsg::IdleShrink(shrink_gen));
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
        });
    }

    fn cancel_pending_shrink(st: &mut BackdropSyncState) {
        if st.shrink_scheduled {
            st.idle_shrink_gen = st.idle_shrink_gen.wrapping_add(1);
            st.shrink_scheduled = false;
        }
        st.idle_shrink_ready = false;
    }

    fn cancel_pending_fade(st: &mut BackdropSyncState) {
        if st.fade_active {
            FADE_GEN.fetch_add(1, Ordering::AcqRel);
            st.fade_active = false;
        }
    }

    fn start_fade_in(target_op: f32, st: &mut BackdropSyncState) {
        let my_gen = FADE_GEN.fetch_add(1, Ordering::AcqRel).wrapping_add(1);
        st.fade_target_op = target_op;
        st.fade_active = true;
        std::thread::spawn(move || {
            for factor in FADE_IN_STEPS {
                std::thread::sleep(std::time::Duration::from_millis(FADE_IN_STEP_MS));
                if FADE_GEN.load(Ordering::Acquire) != my_gen {
                    break;
                }
                if let Ok(guard) = handle_cell().lock() {
                    if let Some(h) = guard.as_ref() {
                        let _ = h.tx.send(BackdropMsg::FadeStep(my_gen, factor));
                        unsafe {
                            let _ = PostMessageW(
                                HWND(h.hwnd_raw as *mut c_void),
                                WM_APP_PROCESS_QUEUE,
                                WPARAM(0),
                                LPARAM(0),
                            );
                        }
                    } else {
                        break;
                    }
                } else {
                    break;
                }
            }
        });
    }

    unsafe fn refresh_backdrop_zorder(hwnd: HWND, main_hwnd_raw: isize) {
        let insert_after = if main_hwnd_raw != 0 {
            HWND(main_hwnd_raw as *mut c_void)
        } else {
            HWND(-1isize as *mut c_void) // HWND_TOPMOST
        };
        let _ = SetWindowPos(
            hwnd,
            insert_after,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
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
        let local_rect_opt = if fullscreen_hidden {
            None
        } else {
            geom.and_then(|g| {
                compute_local_backdrop_rect(&g, tf.width_px, tf.height_px, tf.scale_factor)
            })
        };

        let (Some(local_rect), Some(g)) = (local_rect_opt, geom) else {
            cancel_pending_fade(st);
            cancel_pending_shrink(st);
            st.hwnd_expanded = false;
            if st.shown {
                let _ = ShowWindow(hwnd, SW_HIDE);
                st.shown = false;
            }
            return false;
        };

        let visual_op = compute_backdrop_visual_opacity(g.opacity);
        if visual_op <= 0.01 {
            cancel_pending_fade(st);
            cancel_pending_shrink(st);
            st.hwnd_expanded = false;
            if st.shown {
                let _ = ShowWindow(hwnd, SW_HIDE);
                st.shown = false;
            }
            return false;
        }

        let canvas_rect = BackdropPixelRect {
            x: tf.x_px,
            y: tf.y_px,
            width: tf.width_px.max(8),
            height: tf.height_px.max(6),
        };
        let bar_bottom = local_rect
            .y
            .saturating_add(local_rect.height)
            .clamp(6, canvas_rect.height);
        let allow_shrink = !st.hwnd_expanded || force_zorder || st.idle_shrink_ready;
        let (target_hwnd_rect, is_collapsed) =
            compute_backdrop_hwnd_rect(canvas_rect, local_rect, tf.scale_factor, allow_shrink);

        if is_collapsed {
            if st.idle_shrink_ready || force_zorder || !st.hwnd_expanded {
                st.hwnd_expanded = false;
                st.idle_shrink_ready = false;
                st.shrink_scheduled = false;
            } else if st.hwnd_expanded
                && st
                    .last_hwnd_rect
                    .map(|prev| prev.height > bar_bottom)
                    .unwrap_or(false)
                && !st.shrink_scheduled
            {
                st.idle_shrink_gen = st.idle_shrink_gen.wrapping_add(1);
                st.shrink_scheduled = true;
                schedule_idle_shrink(st.idle_shrink_gen);
            }
        } else {
            cancel_pending_shrink(st);
            st.hwnd_expanded = true;
        }

        // Mantieni l'HWND alla misura richiesta solo quando cambia stato (mai durante le animazioni
        // intermedie dei pannelli), senza spostare x/y o offset del visual.
        let need_hwnd_update = if is_collapsed && !allow_shrink {
            force_zorder
                || st.last_main_hwnd != tf.main_hwnd_raw
                || st
                    .last_hwnd_rect
                    .map(|prev| {
                        prev.x != canvas_rect.x
                            || prev.y != canvas_rect.y
                            || prev.width != canvas_rect.width
                            || prev.height < bar_bottom
                    })
                    .unwrap_or(true)
        } else {
            force_zorder
                || st.last_hwnd_rect != Some(target_hwnd_rect)
                || st.last_main_hwnd != tf.main_hwnd_raw
        };

        let effective_hwnd_rect = if is_collapsed && !allow_shrink {
            st.last_hwnd_rect
                .filter(|prev| {
                    prev.x == canvas_rect.x
                        && prev.y == canvas_rect.y
                        && prev.width == canvas_rect.width
                        && prev.height >= bar_bottom
                })
                .unwrap_or(target_hwnd_rect)
        } else {
            target_hwnd_rect
        };

        // Quando il pannello cresce, espandi HWND e root PRIMA di allargare il visual/clip.
        if need_hwnd_update {
            set_backdrop_bounds(hwnd, tf.main_hwnd_raw, effective_hwnd_rect);
            st.last_hwnd_rect = Some(effective_hwnd_rect);
            st.last_main_hwnd = tf.main_hwnd_raw;
        } else if !st.shown {
            refresh_backdrop_zorder(hwnd, tf.main_hwnd_raw);
        }

        ensure_root_size(pipe, canvas_rect.width, canvas_rect.height);
        ensure_blur_visual_rect(pipe, local_rect);
        if !update_geometric_clip(pipe, local_rect, &g, tf.scale_factor, &mut st.last_clip_key) {
            cancel_pending_fade(st);
            cancel_pending_shrink(st);
            st.hwnd_expanded = false;
            if st.shown {
                let _ = ShowWindow(hwnd, SW_HIDE);
                st.shown = false;
            }
            return false;
        }

        refresh_blur_brush(pipe, tf.scale_factor, g.opacity);
        let want_fade_in = g.fade_in.unwrap_or(false) && !st.shown;
        if want_fade_in {
            let _ = pipe.blur_visual.SetOpacity(0.0);
            pipe.last_visual_opacity = 0.0;
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            st.shown = true;
            start_fade_in(visual_op, st);
        } else {
            cancel_pending_fade(st);
            if (pipe.last_visual_opacity - visual_op).abs() >= 0.005 {
                let _ = pipe.blur_visual.SetOpacity(visual_op);
                pipe.last_visual_opacity = visual_op;
            }
            if !st.shown {
                let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
                st.shown = true;
            }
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

            // WS_EX_NOREDIRECTIONBITMAP impedisce qualsiasi sfondo GDI nero dietro gli angoli curvi;
            // WS_EX_LAYERED | WS_EX_TRANSPARENT garantisce il click-through reale verso le altre app.
            let Ok(hwnd) = CreateWindowExW(
                WS_EX_NOREDIRECTIONBITMAP
                    | WS_EX_LAYERED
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

            let mut pipe = match init_composition_pipeline(hwnd, 8, 6, initial_cmd.scale_factor) {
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

            let backend_id = if pipe.blur_active {
                "directcomposition-blur"
            } else {
                "directcomposition"
            };
            let active_reason = if pipe.blur_active {
                "DirectComposition (HostBackdropBrush + GaussianBlur GPU + CompositionGeometricClip)"
            } else {
                "DirectComposition (HostBackdropBrush diretto + CompositionGeometricClip, blur GPU non disponibile)"
            };
            let mut cur_tf = initial_cmd;
            let mut cur_geom: Option<NotchBackdropGeometry> =
                pending_geom_cell().lock().ok().and_then(|mut g| g.take());
            let mut fullscreen_hidden = false;
            let mut sync_st = BackdropSyncState {
                last_hwnd_rect: None,
                last_clip_key: None,
                last_main_hwnd: 0,
                shown: false,
                hwnd_expanded: false,
                idle_shrink_gen: 0,
                shrink_scheduled: false,
                idle_shrink_ready: false,
                fade_target_op: 1.0,
                fade_active: false,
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
                    let mut force_zorder = false;
                    while let Ok(item) = rx.try_recv() {
                        match item {
                            BackdropMsg::Transform(t) => {
                                if (cur_tf.scale_factor - t.scale_factor).abs() > 0.001 {
                                    sync_st.last_clip_key = None;
                                    refresh_blur_brush(
                                        &mut pipe,
                                        t.scale_factor,
                                        cur_geom.and_then(|g| g.opacity),
                                    );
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
                            BackdropMsg::IdleShrink(shrink_gen) => {
                                if sync_st.shrink_scheduled && shrink_gen == sync_st.idle_shrink_gen
                                {
                                    sync_st.shrink_scheduled = false;
                                    sync_st.idle_shrink_ready = true;
                                    dirty = true;
                                }
                            }
                            BackdropMsg::FadeStep(fade_gen, factor) => {
                                if sync_st.shown
                                    && sync_st.fade_active
                                    && fade_gen == FADE_GEN.load(Ordering::Acquire)
                                {
                                    let step_op = (sync_st.fade_target_op * factor).clamp(0.0, 1.0);
                                    if (pipe.last_visual_opacity - step_op).abs() >= 0.004 {
                                        let _ = pipe.blur_visual.SetOpacity(step_op);
                                        pipe.last_visual_opacity = step_op;
                                    }
                                    if factor >= 0.999 {
                                        sync_st.fade_active = false;
                                    }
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
                                    backend: if pipe.blur_active {
                                        "directcomposition-blur"
                                    } else {
                                        backend_id
                                    }
                                    .to_string(),
                                    reason: if active_now {
                                        if pipe.blur_active {
                                            "DirectComposition (HostBackdropBrush + GaussianBlur GPU + CompositionGeometricClip)"
                                        } else {
                                            active_reason
                                        }
                                        .to_string()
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
            opacity: None,
            fade_in: None,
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
            opacity: Some(0.5),
            fade_in: Some(true),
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
            opacity: Some(0.25),
            fade_in: None,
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
        let ultra_max_y = ultra_pts
            .iter()
            .map(|p| p.y)
            .fold(f32::NEG_INFINITY, f32::max);
        assert_eq!(ultra_min_y, 0.0);
        assert!((25.0..=26.0).contains(&ultra_max_y));

        let collapsed_pts = build_notch_polygon_local_fpoints(600, 54, 26.0, 28.0, 1.5).unwrap();
        assert!(collapsed_pts.len() >= 20);
        let c_min_x = collapsed_pts
            .iter()
            .map(|p| p.x)
            .fold(f32::INFINITY, f32::min);
        let c_max_x = collapsed_pts
            .iter()
            .map(|p| p.x)
            .fold(f32::NEG_INFINITY, f32::max);
        let c_min_y = collapsed_pts
            .iter()
            .map(|p| p.y)
            .fold(f32::INFINITY, f32::min);
        let c_max_y = collapsed_pts
            .iter()
            .map(|p| p.y)
            .fold(f32::NEG_INFINITY, f32::max);
        assert_eq!(c_min_y, 0.0);
        assert!(c_min_x >= 0.25);
        assert!(c_max_x <= 599.75);
        assert!((53.0..=54.0).contains(&c_max_y));

        // Pannello espanso (136px logici a 1.0x)
        let expanded_pts = build_notch_polygon_local_fpoints(512, 136, 26.0, 28.0, 1.0).unwrap();
        assert!(expanded_pts.len() >= 40);
        let e_min_y = expanded_pts
            .iter()
            .map(|p| p.y)
            .fold(f32::INFINITY, f32::min);
        let e_max_y = expanded_pts
            .iter()
            .map(|p| p.y)
            .fold(f32::NEG_INFINITY, f32::max);
        assert_eq!(e_min_y, 0.0);
        assert!((135.0..=136.0).contains(&e_max_y));
    }

    #[test]
    fn computes_dpi_scaled_blur_sigma_within_bounds() {
        assert!((compute_blur_sigma_px(0.5) - 6.0).abs() < 0.01);
        assert!((compute_blur_sigma_px(1.0) - 10.0).abs() < 0.01);
        assert!((compute_blur_sigma_px(1.5) - 15.0).abs() < 0.01);
        assert!((compute_blur_sigma_px(2.25) - 22.5).abs() < 0.01);
        assert!((compute_blur_sigma_px(4.0) - 26.0).abs() < 0.01);
        assert!((compute_blur_sigma_px(f64::NAN) - 10.0).abs() < 0.01);
    }

    #[test]
    fn scales_backdrop_opacity_and_blur_sigma_gradually() {
        assert!((compute_backdrop_visual_opacity(None) - 1.0).abs() < 0.001);
        assert!((compute_backdrop_visual_opacity(Some(f64::NAN)) - 1.0).abs() < 0.001);
        assert!((compute_backdrop_visual_opacity(Some(-0.4)) - 0.0).abs() < 0.001);
        assert!((compute_backdrop_visual_opacity(Some(0.25)) - 0.25).abs() < 0.001);
        assert!((compute_backdrop_visual_opacity(Some(0.5)) - 0.5).abs() < 0.001);
        assert!((compute_backdrop_visual_opacity(Some(0.75)) - 0.75).abs() < 0.001);
        assert!((compute_backdrop_visual_opacity(Some(1.8)) - 1.0).abs() < 0.001);

        let full = compute_effective_blur_sigma_px(1.0, Some(1.0));
        let mid = compute_effective_blur_sigma_px(1.0, Some(0.5));
        let low = compute_effective_blur_sigma_px(1.0, Some(0.25));
        let min_s = compute_effective_blur_sigma_px(1.0, Some(0.0));
        assert!(full > mid && mid > low && low > min_s);
        assert!((full - 10.0).abs() < 0.01);
        assert!(min_s >= 1.0);
        // Quantizzazione a passi da 0.05: valori vicini ricadono nello stesso bucket
        assert!(
            (compute_effective_blur_sigma_px(1.5, Some(0.51))
                - compute_effective_blur_sigma_px(1.5, Some(0.49)))
            .abs()
                < 0.01
        );
    }

    #[test]
    fn computes_local_canvas_offset_rect_without_moving_hwnd() {
        let geom = NotchBackdropGeometry {
            x: 170.0,
            y: 0.0,
            width: 620.0,
            height: 216.0,
            ear_radius: 26.0,
            bottom_radius: 28.0,
            opacity: Some(0.65),
            fade_in: Some(true),
            visible: true,
        };
        assert_eq!(
            compute_local_backdrop_rect(&geom, 1440, 840, 1.5),
            Some(BackdropPixelRect {
                x: 255,
                y: 0,
                width: 930,
                height: 324,
            })
        );
        let hidden = NotchBackdropGeometry {
            visible: false,
            ..geom
        };
        assert_eq!(compute_local_backdrop_rect(&hidden, 960, 560, 1.0), None);
    }

    #[test]
    fn clamps_backdrop_hwnd_height_when_closed_and_expands_for_panels() {
        let canvas = BackdropPixelRect {
            x: 480,
            y: 0,
            width: 960,
            height: 560,
        };
        let closed = BackdropPixelRect {
            x: 250,
            y: 0,
            width: 460,
            height: 36,
        };
        let ultra = BackdropPixelRect {
            x: 380,
            y: 0,
            width: 200,
            height: 26,
        };
        let expanded = BackdropPixelRect {
            x: 170,
            y: 0,
            width: 620,
            height: 216,
        };

        assert_eq!(
            compute_backdrop_hwnd_rect(canvas, closed, 1.0, true),
            (
                BackdropPixelRect {
                    x: 480,
                    y: 0,
                    width: 960,
                    height: 36,
                },
                true
            )
        );
        assert_eq!(
            compute_backdrop_hwnd_rect(canvas, ultra, 1.0, true),
            (
                BackdropPixelRect {
                    x: 480,
                    y: 0,
                    width: 960,
                    height: 26,
                },
                true
            )
        );
        // Durante l'animazione di chiusura resta ancora al canvas finché allow_idle_shrink è false
        assert_eq!(
            compute_backdrop_hwnd_rect(canvas, closed, 1.0, false),
            (canvas, true)
        );
        assert_eq!(
            compute_backdrop_hwnd_rect(canvas, expanded, 1.0, true),
            (canvas, false)
        );
    }
}
