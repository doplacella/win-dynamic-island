use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::Notify;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WeatherPayload {
    pub city: String,
    pub temp_c: f64,
    pub apparent_temp_c: f64,
    pub min_temp_c: f64,
    pub max_temp_c: f64,
    pub humidity: u8,
    pub wind_kmh: f64,
    pub condition: String,
    pub condition_label: String,
    pub is_day: bool,
    pub updated_at: String,
}

pub struct WeatherState {
    pub current: Arc<Mutex<Option<WeatherPayload>>>,
    pub custom_city: Arc<Mutex<Option<String>>>,
    pub refresh_notify: Arc<Notify>,
}

#[derive(Deserialize)]
struct GeoIpResponse {
    city: Option<String>,
    latitude: String,
    longitude: String,
}

#[derive(Deserialize)]
struct OpenMeteoGeoResponse {
    results: Option<Vec<OpenMeteoGeoResult>>,
}

#[derive(Deserialize)]
struct OpenMeteoGeoResult {
    name: String,
    latitude: f64,
    longitude: f64,
}

#[derive(Deserialize)]
struct OpenMeteoForecastResponse {
    current: OpenMeteoCurrent,
    daily: OpenMeteoDaily,
}

#[derive(Deserialize)]
struct OpenMeteoCurrent {
    time: String,
    temperature_2m: f64,
    apparent_temperature: f64,
    relative_humidity_2m: u8,
    weather_code: u8,
    wind_speed_10m: f64,
    is_day: u8,
}

#[derive(Deserialize)]
struct OpenMeteoDaily {
    temperature_2m_max: Vec<f64>,
    temperature_2m_min: Vec<f64>,
}

pub fn init_weather(app: AppHandle) -> WeatherState {
    let current: Arc<Mutex<Option<WeatherPayload>>> = Arc::new(Mutex::new(None));
    let custom_city: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));
    let refresh_notify = Arc::new(Notify::new());

    let current_clone = current.clone();
    let city_clone = custom_city.clone();
    let notify_clone = refresh_notify.clone();

    tauri::async_runtime::spawn(async move {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .user_agent("WinDynamicIsland/0.4")
            .build()
            .expect("Errore creazione client HTTP reqwest");

        loop {
            let preferred_city = city_clone.lock().ok().and_then(|g| g.clone());

            match fetch_weather(&client, preferred_city.as_deref()).await {
                Ok(payload) => {
                    let mut guard = current_clone.lock().unwrap();
                    if *guard != Some(payload.clone()) {
                        *guard = Some(payload.clone());
                        let _ = app.emit("weather:update", &payload);
                    }
                }
                Err(err) => {
                    eprintln!("[Weather] Errore aggiornamento meteo: {err}");
                }
            }

            tokio::select! {
                _ = tokio::time::sleep(Duration::from_secs(15 * 60)) => {}
                _ = notify_clone.notified() => {}
            }
        }
    });

    WeatherState {
        current,
        custom_city,
        refresh_notify,
    }
}

async fn fetch_weather(
    client: &reqwest::Client,
    custom_city: Option<&str>,
) -> Result<WeatherPayload, String> {
    let (city_name, lat, lon) = match custom_city.map(str::trim).filter(|s| !s.is_empty()) {
        Some(query_city) => {
            let geo = client
                .get("https://geocoding-api.open-meteo.com/v1/search")
                .query(&[
                    ("name", query_city),
                    ("count", "1"),
                    ("language", "it"),
                    ("format", "json"),
                ])
                .send()
                .await
                .map_err(|e| e.to_string())?
                .json::<OpenMeteoGeoResponse>()
                .await
                .map_err(|e| e.to_string())?;

            let first = geo
                .results
                .and_then(|mut r| r.drain(..).next())
                .ok_or_else(|| format!("Città non trovata: {query_city}"))?;

            (first.name, first.latitude, first.longitude)
        }
        None => {
            let ip_geo = client
                .get("https://get.geojs.io/v1/ip/geo.json")
                .send()
                .await
                .map_err(|e| e.to_string())?
                .json::<GeoIpResponse>()
                .await
                .map_err(|e| e.to_string())?;

            let lat = ip_geo.latitude.parse::<f64>().map_err(|e| e.to_string())?;
            let lon = ip_geo.longitude.parse::<f64>().map_err(|e| e.to_string())?;
            let city = ip_geo
                .city
                .filter(|c| !c.is_empty())
                .unwrap_or_else(|| "Posizione locale".to_string());

            (city, lat, lon)
        }
    };

    let forecast = client
        .get("https://api.open-meteo.com/v1/forecast")
        .query(&[
            ("latitude", lat.to_string()),
            ("longitude", lon.to_string()),
            (
                "current",
                "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day".to_string(),
            ),
            (
                "daily",
                "temperature_2m_max,temperature_2m_min".to_string(),
            ),
            ("timezone", "auto".to_string()),
            ("forecast_days", "1".to_string()),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json::<OpenMeteoForecastResponse>()
        .await
        .map_err(|e| e.to_string())?;

    let (condition, condition_label) = map_wmo_code(forecast.current.weather_code);
    let updated_at = forecast
        .current
        .time
        .split('T')
        .nth(1)
        .unwrap_or("--:--")
        .to_string();

    Ok(WeatherPayload {
        city: city_name,
        temp_c: forecast.current.temperature_2m,
        apparent_temp_c: forecast.current.apparent_temperature,
        min_temp_c: forecast
            .daily
            .temperature_2m_min
            .first()
            .copied()
            .unwrap_or(forecast.current.temperature_2m),
        max_temp_c: forecast
            .daily
            .temperature_2m_max
            .first()
            .copied()
            .unwrap_or(forecast.current.temperature_2m),
        humidity: forecast.current.relative_humidity_2m,
        wind_kmh: forecast.current.wind_speed_10m,
        condition: condition.to_string(),
        condition_label: condition_label.to_string(),
        is_day: forecast.current.is_day == 1,
        updated_at,
    })
}

fn map_wmo_code(code: u8) -> (&'static str, &'static str) {
    match code {
        0 => ("clear", "Sereno"),
        1 | 2 => ("partly-cloudy", "Poco nuvoloso"),
        3 => ("cloudy", "Nuvoloso"),
        45 | 48 => ("fog", "Nebbia"),
        51..=67 | 80..=82 => ("rain", "Pioggia"),
        71..=77 | 85 | 86 => ("snow", "Neve"),
        95..=99 => ("storm", "Temporale"),
        _ => ("cloudy", "Variabile"),
    }
}

#[tauri::command]
pub fn get_weather_state(state: State<'_, WeatherState>) -> Option<WeatherPayload> {
    state.current.lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
pub fn set_weather_city(city: Option<String>, state: State<'_, WeatherState>) {
    if let Ok(mut guard) = state.custom_city.lock() {
        *guard = city.filter(|s| !s.trim().is_empty());
    }
    state.refresh_notify.notify_one();
}

#[tauri::command]
pub fn refresh_weather(state: State<'_, WeatherState>) {
    state.refresh_notify.notify_one();
}
