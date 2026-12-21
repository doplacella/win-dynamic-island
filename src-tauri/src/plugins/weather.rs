use chrono::{Datelike, NaiveDate, Timelike, Weekday};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::Notify;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HourlyForecastItem {
    pub time_iso: String,
    pub hour_label: String,
    pub temp_c: f64,
    pub precipitation_prob: u8,
    pub condition: String,
    pub condition_label: String,
    pub is_day: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DailyForecastItem {
    pub date_iso: String,
    pub day_label: String,
    pub min_temp_c: f64,
    pub max_temp_c: f64,
    pub condition: String,
    pub condition_label: String,
}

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
    pub sunrise: String,
    pub sunset: String,
    pub sunrise_minutes: u32,
    pub sunset_minutes: u32,
    pub city_time_minutes: u32,
    pub hourly: Vec<HourlyForecastItem>,
    pub daily: Vec<DailyForecastItem>,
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
    hourly: Option<OpenMeteoHourly>,
    daily: OpenMeteoDaily,
}

#[derive(Deserialize)]
struct OpenMeteoHourly {
    time: Option<Vec<String>>,
    temperature_2m: Option<Vec<Option<f64>>>,
    precipitation_probability: Option<Vec<Option<f64>>>,
    weather_code: Option<Vec<Option<u8>>>,
    is_day: Option<Vec<Option<u8>>>,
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
    time: Option<Vec<String>>,
    temperature_2m_max: Vec<f64>,
    temperature_2m_min: Vec<f64>,
    weather_code: Option<Vec<u8>>,
    sunrise: Option<Vec<String>>,
    sunset: Option<Vec<String>>,
}

fn short_italian_weekday(date_iso: &str, idx: usize) -> String {
    if idx == 0 {
        return "Oggi".to_string();
    }
    if idx == 1 {
        return "Domani".to_string();
    }
    if let Ok(d) = NaiveDate::parse_from_str(date_iso, "%Y-%m-%d") {
        let lbl = match d.weekday() {
            Weekday::Mon => "Lun",
            Weekday::Tue => "Mar",
            Weekday::Wed => "Mer",
            Weekday::Thu => "Gio",
            Weekday::Fri => "Ven",
            Weekday::Sat => "Sab",
            Weekday::Sun => "Dom",
        };
        return lbl.to_string();
    }
    date_iso.to_string()
}

fn parse_iso_hhmm(iso_dt: &str, fallback_hhmm: &str, fallback_mins: u32) -> (String, u32) {
    if let Some(time_part) = iso_dt.split('T').nth(1) {
        let mut parts = time_part.split(':');
        if let (Some(h_str), Some(m_str)) = (parts.next(), parts.next()) {
            if let (Ok(h), Ok(m)) = (h_str.parse::<u32>(), m_str.parse::<u32>()) {
                let hhmm = format!("{:02}:{:02}", h.min(23), m.min(59));
                return (hhmm, h.min(23) * 60 + m.min(59));
            }
        }
    }
    (fallback_hhmm.to_string(), fallback_mins)
}

fn build_hourly_forecast_items(
    hourly: Option<&OpenMeteoHourly>,
    current_time_iso: &str,
    fallback_temp_c: f64,
    fallback_code: u8,
    fallback_is_day: bool,
    limit: usize,
) -> Vec<HourlyForecastItem> {
    let Some(h) = hourly else {
        return Vec::new();
    };
    let Some(times) = h.time.as_ref() else {
        return Vec::new();
    };
    if times.is_empty() || limit == 0 {
        return Vec::new();
    }

    let cur_hour_prefix = current_time_iso.get(..13);
    let start_idx = cur_hour_prefix
        .and_then(|prefix| times.iter().position(|t| t.get(..13) == Some(prefix)))
        .or_else(|| times.iter().position(|t| t.as_str() >= current_time_iso))
        .unwrap_or(0);

    let end_idx = start_idx.saturating_add(limit).min(times.len());
    let mut items: Vec<HourlyForecastItem> = Vec::with_capacity(end_idx.saturating_sub(start_idx));

    for (idx, time_iso) in times[start_idx..end_idx].iter().enumerate() {
        let abs_idx = start_idx + idx;
        let (hour_label, _) = parse_iso_hhmm(time_iso, "00:00", 0);
        let temp_c = h
            .temperature_2m
            .as_ref()
            .and_then(|v| v.get(abs_idx))
            .copied()
            .flatten()
            .filter(|v| v.is_finite())
            .unwrap_or(fallback_temp_c);
        let precipitation_prob = h
            .precipitation_probability
            .as_ref()
            .and_then(|v| v.get(abs_idx))
            .copied()
            .flatten()
            .filter(|v| v.is_finite())
            .map(|v| v.round().clamp(0.0, 100.0) as u8)
            .unwrap_or(0);
        let code = h
            .weather_code
            .as_ref()
            .and_then(|v| v.get(abs_idx))
            .copied()
            .flatten()
            .unwrap_or(fallback_code);
        let is_day = h
            .is_day
            .as_ref()
            .and_then(|v| v.get(abs_idx))
            .copied()
            .flatten()
            .map(|flag| flag == 1)
            .unwrap_or(fallback_is_day);
        let (cond, cond_label) = map_wmo_code(code);

        items.push(HourlyForecastItem {
            time_iso: time_iso.clone(),
            hour_label,
            temp_c,
            precipitation_prob,
            condition: cond.to_string(),
            condition_label: cond_label.to_string(),
            is_day,
        });
    }

    items
}

pub fn init_weather(app: AppHandle) -> WeatherState {
    let current: Arc<Mutex<Option<WeatherPayload>>> = Arc::new(Mutex::new(None));
    let custom_city: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));
    let refresh_notify = Arc::new(Notify::new());

    let current_clone = current.clone();
    let city_clone = custom_city.clone();
    let notify_clone = refresh_notify.clone();

    tauri::async_runtime::spawn(async move {
        let client = crate::http_client::shared_http_client().clone();

        loop {
            if crate::is_widgets_paused() {
                tokio::time::sleep(Duration::from_millis(600)).await;
                continue;
            }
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
                "hourly",
                "temperature_2m,precipitation_probability,weather_code,is_day".to_string(),
            ),
            (
                "daily",
                "temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset".to_string(),
            ),
            ("timezone", "auto".to_string()),
            ("forecast_days", "7".to_string()),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json::<OpenMeteoForecastResponse>()
        .await
        .map_err(|e| e.to_string())?;

    let (condition, condition_label) = map_wmo_code(forecast.current.weather_code);
    let now_local = chrono::Local::now();
    let fallback_now_mins = now_local.hour() * 60 + now_local.minute();
    let fallback_now_str = format!("{:02}:{:02}", now_local.hour(), now_local.minute());

    let (updated_at, city_time_minutes) =
        parse_iso_hhmm(&forecast.current.time, &fallback_now_str, fallback_now_mins);

    let (sunrise, sunrise_minutes) = forecast
        .daily
        .sunrise
        .as_ref()
        .and_then(|v| v.first())
        .map(|s| parse_iso_hhmm(s, "06:30", 6 * 60 + 30))
        .unwrap_or_else(|| ("06:30".to_string(), 6 * 60 + 30));

    let (sunset, sunset_minutes) = forecast
        .daily
        .sunset
        .as_ref()
        .and_then(|v| v.first())
        .map(|s| parse_iso_hhmm(s, "18:30", 18 * 60 + 30))
        .unwrap_or_else(|| ("18:30".to_string(), 18 * 60 + 30));

    let daily_count = forecast
        .daily
        .temperature_2m_max
        .len()
        .min(forecast.daily.temperature_2m_min.len())
        .min(7);
    let mut daily_items: Vec<DailyForecastItem> = Vec::with_capacity(daily_count);
    for idx in 0..daily_count {
        let date_iso = forecast
            .daily
            .time
            .as_ref()
            .and_then(|v| v.get(idx))
            .cloned()
            .unwrap_or_else(|| {
                (now_local.date_naive() + chrono::Duration::days(idx as i64))
                    .format("%Y-%m-%d")
                    .to_string()
            });
        let day_code = forecast
            .daily
            .weather_code
            .as_ref()
            .and_then(|v| v.get(idx))
            .copied()
            .unwrap_or(forecast.current.weather_code);
        let (d_cond, d_lbl) = map_wmo_code(day_code);
        daily_items.push(DailyForecastItem {
            day_label: short_italian_weekday(&date_iso, idx),
            date_iso,
            min_temp_c: forecast.daily.temperature_2m_min[idx],
            max_temp_c: forecast.daily.temperature_2m_max[idx],
            condition: d_cond.to_string(),
            condition_label: d_lbl.to_string(),
        });
    }

    let hourly_items = build_hourly_forecast_items(
        forecast.hourly.as_ref(),
        &forecast.current.time,
        forecast.current.temperature_2m,
        forecast.current.weather_code,
        forecast.current.is_day == 1,
        12,
    );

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
        sunrise,
        sunset,
        sunrise_minutes,
        sunset_minutes,
        city_time_minutes,
        hourly: hourly_items,
        daily: daily_items,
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_wmo_codes_to_expected_conditions() {
        assert_eq!(map_wmo_code(0), ("clear", "Sereno"));
        assert_eq!(map_wmo_code(2), ("partly-cloudy", "Poco nuvoloso"));
        assert_eq!(map_wmo_code(3), ("cloudy", "Nuvoloso"));
        assert_eq!(map_wmo_code(45), ("fog", "Nebbia"));
        assert_eq!(map_wmo_code(61), ("rain", "Pioggia"));
        assert_eq!(map_wmo_code(73), ("snow", "Neve"));
        assert_eq!(map_wmo_code(95), ("storm", "Temporale"));
    }

    #[test]
    fn parses_iso_hhmm_with_clamping_and_fallback() {
        assert_eq!(
            parse_iso_hhmm("2026-12-20T07:45", "06:30", 390),
            ("07:45".to_string(), 7 * 60 + 45)
        );
        assert_eq!(
            parse_iso_hhmm("2026-12-20T29:99", "06:30", 390),
            ("23:59".to_string(), 23 * 60 + 59)
        );
        assert_eq!(
            parse_iso_hhmm("invalid", "06:30", 390),
            ("06:30".to_string(), 390)
        );
    }

    #[test]
    fn builds_next_12_hourly_items_from_current_hour_and_handles_nulls() {
        let mut times = Vec::new();
        let mut temps = Vec::new();
        let mut probs = Vec::new();
        let mut codes = Vec::new();
        let mut days = Vec::new();

        for h in 0..24 {
            times.push(format!("2026-12-20T{h:02}:00"));
            temps.push(if h == 21 { None } else { Some(10.0 + h as f64) });
            probs.push(if h == 22 {
                Some(135.4)
            } else if h == 21 {
                None
            } else {
                Some((h * 3) as f64)
            });
            codes.push(if h == 21 { None } else { Some(61) });
            days.push(if h == 21 { None } else { Some(0) });
        }

        let hourly = OpenMeteoHourly {
            time: Some(times),
            temperature_2m: Some(temps),
            precipitation_probability: Some(probs),
            weather_code: Some(codes),
            is_day: Some(days),
        };

        let items =
            build_hourly_forecast_items(Some(&hourly), "2026-12-20T20:15", 19.5, 0, true, 12);
        assert_eq!(items.len(), 4);
        assert_eq!(items[0].hour_label, "20:00");
        assert_eq!(items[0].precipitation_prob, 60);
        assert_eq!(items[1].hour_label, "21:00");
        assert_eq!(items[1].temp_c, 19.5);
        assert_eq!(items[1].precipitation_prob, 0);
        assert_eq!(items[1].condition, "clear");
        assert!(items[1].is_day);
        assert_eq!(items[2].precipitation_prob, 100);
        assert_eq!(items[2].condition, "rain");
        assert!(!items[2].is_day);
    }

    #[test]
    fn deserializes_open_meteo_response_without_hourly_gracefully() {
        let raw = r#"{
            "current": {
                "time": "2026-12-20T21:45",
                "temperature_2m": 8.2,
                "apparent_temperature": 6.4,
                "relative_humidity_2m": 74,
                "weather_code": 2,
                "wind_speed_10m": 11.5,
                "is_day": 0
            },
            "daily": {
                "time": ["2026-12-20"],
                "temperature_2m_max": [11.0],
                "temperature_2m_min": [4.0]
            }
        }"#;
        let parsed: OpenMeteoForecastResponse = serde_json::from_str(raw).unwrap();
        assert!(parsed.hourly.is_none());
        assert_eq!(parsed.current.temperature_2m, 8.2);
        assert!(build_hourly_forecast_items(
            parsed.hourly.as_ref(),
            "2026-12-20T21:45",
            8.2,
            2,
            false,
            12
        )
        .is_empty());
    }
}
