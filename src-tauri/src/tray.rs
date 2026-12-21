use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};

pub fn setup_system_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_spotlight = MenuItem::with_id(
        app,
        "tray_spotlight",
        "Ricerca Rapida (Spotlight)",
        true,
        None::<&str>,
    )?;
    let toggle_compact = MenuItem::with_id(
        app,
        "tray_toggle_compact",
        "Attiva / Disattiva Modalità Ultra-compatta",
        true,
        None::<&str>,
    )?;
    let open_settings = MenuItem::with_id(
        app,
        "tray_settings",
        "Impostazioni Dynamic Island...",
        true,
        None::<&str>,
    )?;
    let open_about = MenuItem::with_id(
        app,
        "tray_about",
        "Guida & Info (About)...",
        true,
        None::<&str>,
    )?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(
        app,
        "tray_quit",
        "Chiudi Dynamic Island",
        true,
        None::<&str>,
    )?;

    let menu = Menu::with_items(
        app,
        &[
            &open_spotlight,
            &toggle_compact,
            &open_settings,
            &open_about,
            &sep,
            &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("wdi-tray")
        .menu(&menu)
        .tooltip("Dynamic Island")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "tray_spotlight" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                }
                let _ = app.emit("hotkey:open-plugin", "spotlight");
            }
            "tray_toggle_compact" => {
                let next = !crate::is_widgets_paused();
                crate::set_widgets_paused_state(app, next);
            }
            "tray_settings" => {
                let app_handle = app.clone();
                std::thread::spawn(move || {
                    if let Err(err) =
                        crate::show_settings_window(Some("bar".to_string()), &app_handle)
                    {
                        eprintln!("[Tray] Errore apertura Impostazioni: {err}");
                    }
                });
            }
            "tray_about" => {
                let app_handle = app.clone();
                std::thread::spawn(move || {
                    if let Err(err) =
                        crate::show_settings_window(Some("about".to_string()), &app_handle)
                    {
                        eprintln!("[Tray] Errore apertura About: {err}");
                    }
                });
            }
            "tray_quit" => {
                crate::exit_application(app);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                }
                if crate::is_widgets_paused() {
                    crate::set_widgets_paused_state(app, false);
                } else {
                    let _ = app.emit("hotkey:open-plugin", "spotlight");
                }
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    let _ = builder.build(app)?;
    Ok(())
}
