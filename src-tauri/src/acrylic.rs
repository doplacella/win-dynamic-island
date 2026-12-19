use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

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

#[cfg(windows)]
mod win {
    use super::{update_status, NotchAcrylicStatus, NotchBackdropGeometry};
    use std::f32::consts::FRAC_PI_2;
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
        D2D1CreateFactory, ID2D1Device, ID2D1DeviceContext, ID2D1Factory1,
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
    const HTTRANSPARENT_VAL: isize = -1;
    const MA_NOACTIVATE_VAL: isize = 3;
    const WM_APP_PROCESS_QUEUE: u32 = WM_APP + 41;
    const WM_APP_SHUTDOWN: u32 = WM_APP + 42;
    const ARC_STEPS: usize = 14;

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
            WM_ERASEBKGND_MSG => LRESULT(1),
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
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
        let safe_w = width_px.max(64);
        let safe_h = height_px.max(64);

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
        root.SetSize(Vector2 {
            X: safe_w as f32,
            Y: safe_h as f32,
        })
        .map_err(|e| format!("root.SetSize fallito: {e}"))?;

        let blur_visual = compositor
            .CreateSpriteVisual()
            .map_err(|e| format!("CreateSpriteVisual fallito: {e}"))?;
        blur_visual
            .SetSize(Vector2 {
                X: safe_w as f32,
                Y: safe_h as f32,
            })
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

    fn ensure_surface_size(pipe: &mut CompositionPipeline, width_px: i32, height_px: i32) {
        let safe_w = width_px.max(64);
        let safe_h = height_px.max(64);
        if pipe.surface_w == safe_w && pipe.surface_h == safe_h {
            return;
        }
        unsafe {
            let Ok(new_surface) = pipe.gfx_device.CreateDrawingSurface(
                Size {
                    Width: safe_w as f32,
                    Height: safe_h as f32,
                },
                DirectXPixelFormat::B8G8R8A8UIntNormalized,
                DirectXAlphaMode::Premultiplied,
            ) else {
                return;
            };
            let Ok(icomp) = new_surface.cast::<ICompositionSurface>() else {
                return;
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
            }
        }
    }

    fn push_arc_points(
        pts: &mut Vec<D2D_POINT_2F>,
        cx: f32,
        cy: f32,
        r: f32,
        start_angle: f32,
        end_angle: f32,
        skip_first: bool,
    ) {
        let start_i = if skip_first { 1 } else { 0 };
        for i in start_i..=ARC_STEPS {
            let t = i as f32 / ARC_STEPS as f32;
            let a = start_angle + (end_angle - start_angle) * t;
            pts.push(D2D_POINT_2F {
                x: cx + r * a.cos(),
                y: cy + r * a.sin(),
            });
        }
    }

    fn build_notch_polygon_points(
        geom: &NotchBackdropGeometry,
        scale: f64,
    ) -> Option<Vec<D2D_POINT_2F>> {
        let s = scale.max(0.5) as f32;
        let left_outer = (geom.x as f32) * s;
        let top_y = (geom.y as f32) * s;
        let total_w = (geom.width as f32) * s;
        let total_h = (geom.height as f32) * s;
        if total_w < 8.0 || total_h < 6.0 {
            return None;
        }

        // Leggero inset (0.4px logici) per evitare che la sfocatura sbordi fuori dal bordo SVG 1.25px
        let inset = 0.4 * s;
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

        let mut pts = Vec::with_capacity(ARC_STEPS * 4 + 8);
        // Spigolo esterno superiore sinistro -> destro
        pts.push(D2D_POINT_2F {
            x: left_outer + inset,
            y: top_y,
        });
        // Orecchio concavo superiore destro: centro (right_outer - inset, top_y + ear_r)
        push_arc_points(
            &mut pts,
            right_inner + ear_r,
            top_y + ear_r,
            ear_r,
            -FRAC_PI_2,
            -std::f32::consts::PI,
            false,
        );
        // Lato destro + angolo inferiore destro convesso
        push_arc_points(
            &mut pts,
            right_flat_x,
            vertical_end_y,
            bot_r,
            0.0,
            FRAC_PI_2,
            false,
        );
        // Base inferiore + angolo inferiore sinistro convesso
        push_arc_points(
            &mut pts,
            left_flat_x,
            vertical_end_y,
            bot_r,
            FRAC_PI_2,
            std::f32::consts::PI,
            false,
        );
        // Lato sinistro + orecchio concavo superiore sinistro: centro (left_inner - ear_r, top_y + ear_r)
        push_arc_points(
            &mut pts,
            left_inner - ear_r,
            top_y + ear_r,
            ear_r,
            0.0,
            -FRAC_PI_2,
            false,
        );

        Some(pts)
    }

    fn redraw_mask(
        pipe: &CompositionPipeline,
        geom: Option<NotchBackdropGeometry>,
        scale_factor: f64,
    ) -> bool {
        unsafe {
            let Ok(interop) = pipe.mask_surface.cast::<ICompositionDrawingSurfaceInterop>() else {
                return false;
            };
            let mut offset = POINT::default();
            let Ok(d2d_dc) = interop.BeginDraw::<ID2D1DeviceContext>(None, &mut offset) else {
                return false;
            };

            d2d_dc.SetDpi(96.0, 96.0);
            let tx = Matrix3x2 {
                M11: 1.0,
                M12: 0.0,
                M21: 0.0,
                M22: 1.0,
                M31: offset.x as f32,
                M32: offset.y as f32,
            };
            d2d_dc.SetTransform(&tx);
            d2d_dc.Clear(Some(&D2D1_COLOR_F {
                r: 0.0,
                g: 0.0,
                b: 0.0,
                a: 0.0,
            }));

            let mut has_shape = false;
            if let Some(g) = geom {
                if g.visible {
                    if let Some(pts) = build_notch_polygon_points(&g, scale_factor) {
                        if let Ok(path) = pipe.d2d_factory.CreatePathGeometry() {
                            if let Ok(sink) = path.Open() {
                                sink.BeginFigure(pts[0], D2D1_FIGURE_BEGIN_FILLED);
                                sink.AddLines(&pts[1..]);
                                sink.EndFigure(D2D1_FIGURE_END_CLOSED);
                                if sink.Close().is_ok() {
                                    if let Ok(white) = d2d_dc.CreateSolidColorBrush(
                                        &D2D1_COLOR_F {
                                            r: 1.0,
                                            g: 1.0,
                                            b: 1.0,
                                            a: 1.0,
                                        },
                                        None,
                                    ) {
                                        d2d_dc.FillGeometry(&path, &white, None);
                                        has_shape = true;
                                    }
                                }
                            }
                        }
                    }
                }
            }

            drop(d2d_dc);
            let _ = interop.EndDraw();
            has_shape
        }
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

        // Se il thread di composizione è già avviato, invia semplicemente il nuovo transform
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
            let _ = RoInitialize(RO_INIT_SINGLETHREADED);

            let class_name = w!("WinDynamicIslandAcrylicBackdrop");
            let wc = WNDCLASSW {
                lpfnWndProc: Some(backdrop_wndproc),
                hInstance: HINSTANCE(std::ptr::null_mut()),
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassW(&wc);

            let Ok(hwnd) = CreateWindowExW(
                WS_EX_NOREDIRECTIONBITMAP
                    | WS_EX_TRANSPARENT
                    | WS_EX_TOOLWINDOW
                    | WS_EX_NOACTIVATE
                    | WS_EX_TOPMOST,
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
                        reason: "Impossibile creare la finestra di composizione Win32".to_string(),
                    },
                );
                RoUninitialize();
                return;
            };

            let mut pipe = match init_composition_pipeline(
                hwnd,
                initial_cmd.width_px,
                initial_cmd.height_px,
            ) {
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
            let mut last_drawn_visible = false;

            let mut is_active = false;
            if let Some(g) = cur_geom {
                if g.visible {
                    is_active = redraw_mask(&pipe, Some(g), cur_tf.scale_factor);
                    last_drawn_visible = is_active;
                    position_behind_main(hwnd, &cur_tf, is_active);
                }
            }

            update_status(
                app_clone.as_ref(),
                NotchAcrylicStatus {
                    supported: true,
                    active: is_active,
                    backend: "directcomposition".to_string(),
                    reason: "HostBackdropBrush + Direct2D alpha mask attivi".to_string(),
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
                                cur_tf = t;
                                ensure_surface_size(&mut pipe, cur_tf.width_px, cur_tf.height_px);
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
                        let drawn = redraw_mask(&pipe, cur_geom, cur_tf.scale_factor);
                        if drawn != last_drawn_visible || !wants_shape {
                            last_drawn_visible = drawn;
                            need_reposition = true;
                            update_status(
                                app_clone.as_ref(),
                                NotchAcrylicStatus {
                                    supported: true,
                                    active: drawn && !fullscreen_hidden,
                                    backend: "directcomposition".to_string(),
                                    reason: if drawn {
                                        "HostBackdropBrush + Direct2D alpha mask attivi".to_string()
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
