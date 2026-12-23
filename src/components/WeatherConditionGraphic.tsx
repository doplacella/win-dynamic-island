import React from "react";
import { WeatherCondition, WeatherIconStyle } from "../types/plugins";

interface WeatherConditionGraphicProps {
  condition: WeatherCondition;
  isDay: boolean;
  style?: WeatherIconStyle;
  className?: string;
  monoInherit?: boolean;
  animated?: boolean;
}

export const WeatherConditionGraphic: React.FC<
  WeatherConditionGraphicProps
> = ({
  condition,
  isDay,
  style = "classic",
  className = "h-4 w-4",
  monoInherit = false,
  animated = true,
}) => {
  const uid = React.useId().replace(/:/g, "");

  if (style === "meteocons") {
    const sunGrad = `mc-sun-${uid}`;
    const moonGrad = `mc-moon-${uid}`;
    const cloudMain = `mc-cloud-${uid}`;
    const cloudDark = `mc-clouddark-${uid}`;
    const rainGrad = `mc-rain-${uid}`;
    const boltGrad = `mc-bolt-${uid}`;
    const snowGrad = `mc-snow-${uid}`;

    const spinCls = animated ? "wdi-mc-spin" : "";
    const floatCls = animated ? "wdi-mc-float" : "";
    const dropCls = animated ? "wdi-mc-drop" : "";
    const pulseCls = animated ? "wdi-mc-pulse" : "";

    const sunDefs = (
      <linearGradient id={sunGrad} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fde047" />
        <stop offset="55%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#ea580c" />
      </linearGradient>
    );

    const moonDefs = (
      <linearGradient id={moonGrad} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#a5b4fc" />
        <stop offset="55%" stopColor="#6366f1" />
        <stop offset="100%" stopColor="#4338ca" />
      </linearGradient>
    );

    const cloudDefs = (
      <linearGradient id={cloudMain} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="60%" stopColor="#e2e8f0" />
        <stop offset="100%" stopColor="#cbd5e1" />
      </linearGradient>
    );

    const stormCloudDefs = (
      <linearGradient id={cloudDark} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#94a3b8" />
        <stop offset="55%" stopColor="#64748b" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
    );

    switch (condition) {
      case "clear":
        return isDay ? (
          <svg className={className} viewBox="0 0 32 32" fill="none">
            <defs>{sunDefs}</defs>
            <circle cx="16" cy="16" r="6.5" fill={`url(#${sunGrad})`} />
            <g
              className={spinCls}
              stroke="#f59e0b"
              strokeWidth="2.3"
              strokeLinecap="round"
            >
              <path d="M16 3.5v2.6M16 25.9v2.6M3.5 16h2.6M25.9 16h2.6M7.16 7.16l1.84 1.84M23 23l1.84 1.84M7.16 24.84L9 23M23 9l1.84-1.84" />
            </g>
          </svg>
        ) : (
          <svg className={className} viewBox="0 0 32 32" fill="none">
            <defs>{moonDefs}</defs>
            <path
              d="M25.2 19.4A9.8 9.8 0 0 1 12.6 6.8a9.8 9.8 0 1 0 12.6 12.6z"
              fill={`url(#${moonGrad})`}
            />
            <circle
              className={pulseCls}
              cx="22.5"
              cy="8.5"
              r="1.2"
              fill="#fde047"
            />
            <circle
              className={pulseCls}
              style={animated ? { animationDelay: "0.7s" } : undefined}
              cx="25.5"
              cy="12.5"
              r="0.9"
              fill="#fef08a"
            />
          </svg>
        );

      case "partly-cloudy":
        return (
          <svg className={className} viewBox="0 0 32 32" fill="none">
            <defs>
              {isDay ? sunDefs : moonDefs}
              {cloudDefs}
            </defs>
            {isDay ? (
              <>
                <circle cx="11.5" cy="11.5" r="4.8" fill={`url(#${sunGrad})`} />
                <g
                  className={spinCls}
                  stroke="#f59e0b"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <path d="M11.5 3.5v1.8M4.5 11.5h1.8M6.5 6.5l1.3 1.3M16.5 6.5l-1.3 1.3M6.5 16.5l1.3-1.3" />
                </g>
              </>
            ) : (
              <path
                d="M16.5 13.8A6.5 6.5 0 0 1 8.4 5.7a6.5 6.5 0 1 0 8.1 8.1z"
                fill={`url(#${moonGrad})`}
              />
            )}
            <path
              className={floatCls}
              d="M22.8 25.5H10.5a5.5 5.5 0 0 1-.6-10.97A7 7 0 0 1 23.4 16a4.8 4.8 0 0 1-.6 9.5z"
              fill={`url(#${cloudMain})`}
              stroke="rgba(148,163,184,0.45)"
              strokeWidth="0.8"
            />
          </svg>
        );

      case "rain":
        return (
          <svg className={className} viewBox="0 0 32 32" fill="none">
            <defs>
              {cloudDefs}
              <linearGradient id={rainGrad} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#0284c7" />
              </linearGradient>
            </defs>
            <path
              className={floatCls}
              d="M23 20.5H9.5a5.2 5.2 0 0 1-.5-10.37A6.8 6.8 0 0 1 22.3 11.5a4.6 4.6 0 0 1 .7 9z"
              fill={`url(#${cloudMain})`}
              stroke="rgba(148,163,184,0.45)"
              strokeWidth="0.8"
            />
            <g
              stroke={`url(#${rainGrad})`}
              strokeWidth="2.1"
              strokeLinecap="round"
            >
              <path className={dropCls} d="M11 23.5l-1.3 3.8" />
              <path
                className={dropCls}
                style={animated ? { animationDelay: "0.35s" } : undefined}
                d="M16 23.5l-1.3 3.8"
              />
              <path
                className={dropCls}
                style={animated ? { animationDelay: "0.7s" } : undefined}
                d="M21 23.5l-1.3 3.8"
              />
            </g>
          </svg>
        );

      case "storm":
        return (
          <svg className={className} viewBox="0 0 32 32" fill="none">
            <defs>
              {stormCloudDefs}
              <linearGradient id={boltGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>
            <path
              className={floatCls}
              d="M23 20H9.5a5.2 5.2 0 0 1-.5-10.37A6.8 6.8 0 0 1 22.3 11a4.6 4.6 0 0 1 .7 9z"
              fill={`url(#${cloudDark})`}
            />
            <path
              className={pulseCls}
              d="M16.8 14.5L12.2 21.5h3.5l-1.1 6.5 5.4-7.5h-3.6l1.4-6z"
              fill={`url(#${boltGrad})`}
            />
          </svg>
        );

      case "snow":
        return (
          <svg className={className} viewBox="0 0 32 32" fill="none">
            <defs>
              {cloudDefs}
              <linearGradient id={snowGrad} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#bae6fd" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
            <path
              className={floatCls}
              d="M23 20.5H9.5a5.2 5.2 0 0 1-.5-10.37A6.8 6.8 0 0 1 22.3 11.5a4.6 4.6 0 0 1 .7 9z"
              fill={`url(#${cloudMain})`}
              stroke="rgba(148,163,184,0.45)"
              strokeWidth="0.8"
            />
            <g fill={`url(#${snowGrad})`}>
              <circle className={dropCls} cx="11" cy="24.5" r="1.6" />
              <circle
                className={dropCls}
                style={animated ? { animationDelay: "0.4s" } : undefined}
                cx="16"
                cy="26.5"
                r="1.6"
              />
              <circle
                className={dropCls}
                style={animated ? { animationDelay: "0.8s" } : undefined}
                cx="21"
                cy="24.5"
                r="1.6"
              />
            </g>
          </svg>
        );

      case "fog":
        return (
          <svg className={className} viewBox="0 0 32 32" fill="none">
            <defs>{cloudDefs}</defs>
            <path
              className={floatCls}
              d="M22.5 18.5H9.8a4.8 4.8 0 0 1-.5-9.57A6.4 6.4 0 0 1 21.8 10.2a4.3 4.3 0 0 1 .7 8.3z"
              fill={`url(#${cloudMain})`}
              stroke="rgba(148,163,184,0.45)"
              strokeWidth="0.8"
            />
            <g stroke="#94a3b8" strokeWidth="2" strokeLinecap="round">
              <path className={floatCls} d="M7.5 22h17" />
              <path d="M10 25.5h12" />
            </g>
          </svg>
        );

      case "cloudy":
      default:
        return (
          <svg className={className} viewBox="0 0 32 32" fill="none">
            <defs>
              {cloudDefs}
              {stormCloudDefs}
            </defs>
            <path
              d="M24.5 18.5h-9a4 4 0 0 1-.4-7.98A5.2 5.2 0 0 1 25 11.8a3.6 3.6 0 0 1-.5 6.7z"
              fill={`url(#${cloudDark})`}
              opacity="0.7"
            />
            <path
              className={floatCls}
              d="M22.5 24H9.5a5.2 5.2 0 0 1-.5-10.37A6.8 6.8 0 0 1 22.3 15a4.6 4.6 0 0 1 .2 9z"
              fill={`url(#${cloudMain})`}
              stroke="rgba(148,163,184,0.45)"
              strokeWidth="0.8"
            />
          </svg>
        );
    }
  }

  // Stile Pieni / Flat: sagome piene colorate senza contorni
  if (style === "filled") {
    switch (condition) {
      case "clear":
        return isDay ? (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="5" fill="#f59e0b" />
            <g stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round">
              <path d="M12 2.2v2.1M12 19.7v2.1M4.3 4.3l1.5 1.5M18.2 18.2l1.5 1.5M2.2 12h2.1M19.7 12h2.1M4.3 19.7l1.5-1.5M18.2 5.8l1.5-1.5" />
            </g>
          </svg>
        ) : (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#6366f1"
              d="M20.4 13.8A8.5 8.5 0 1 1 10.2 3.6a6.8 6.8 0 0 0 10.2 10.2z"
            />
            <circle cx="17.5" cy="6.2" r="1.1" fill="#fcd34d" />
          </svg>
        );
      case "partly-cloudy":
        return isDay ? (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <circle cx="9.2" cy="9.2" r="4.2" fill="#f59e0b" />
            <path
              fill="#cbd5e1"
              d="M17.8 19.2H8.4a4.1 4.1 0 0 1-.4-8.18 5.2 5.2 0 0 1 10 1.4 3.45 3.45 0 0 1-.2 6.78z"
            />
          </svg>
        ) : (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#818cf8"
              d="M14.5 9.8a4.2 4.2 0 1 1-4.9-4.9 3.4 3.4 0 0 0 4.9 4.9z"
            />
            <path
              fill="#94a3b8"
              d="M17.8 19.2H8.4a4.1 4.1 0 0 1-.4-8.18 5.2 5.2 0 0 1 10 1.4 3.45 3.45 0 0 1-.2 6.78z"
            />
          </svg>
        );
      case "rain":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#94a3b8"
              d="M17.8 15.2H7.4a3.9 3.9 0 0 1-.4-7.78 5 5 0 0 1 9.65 1.3A3.3 3.3 0 0 1 17.8 15.2z"
            />
            <path
              stroke="#0ea5e9"
              strokeWidth="2.2"
              strokeLinecap="round"
              d="M8.5 18l-1 2.8M12.5 18l-1 2.8M16.5 18l-1 2.8"
            />
          </svg>
        );
      case "storm":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#64748b"
              d="M17.8 14.8H7.4a3.9 3.9 0 0 1-.4-7.78 5 5 0 0 1 9.65 1.3A3.3 3.3 0 0 1 17.8 14.8z"
            />
            <path
              fill="#facc15"
              d="M13.2 13.8l-3.4 4.7h2.7l-1 3.7 4.1-5.2h-2.8l1.2-3.2z"
            />
          </svg>
        );
      case "snow":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#94a3b8"
              d="M17.8 15.2H7.4a3.9 3.9 0 0 1-.4-7.78 5 5 0 0 1 9.65 1.3A3.3 3.3 0 0 1 17.8 15.2z"
            />
            <circle cx="8.2" cy="18.8" r="1.4" fill="#38bdf8" />
            <circle cx="12.2" cy="20.2" r="1.4" fill="#7dd3fc" />
            <circle cx="16.2" cy="18.8" r="1.4" fill="#38bdf8" />
          </svg>
        );
      case "fog":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#cbd5e1"
              d="M17.8 14.2H7.4a3.8 3.8 0 0 1-.4-7.58 4.9 4.9 0 0 1 9.5 1.25A3.2 3.2 0 0 1 17.8 14.2z"
            />
            <path
              stroke="#94a3b8"
              strokeWidth="2.2"
              strokeLinecap="round"
              d="M5 17.3h14M7.5 20.5h9"
            />
          </svg>
        );
      case "cloudy":
      default:
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#94a3b8"
              d="M18.4 16.5H10a3.3 3.3 0 0 1-.3-6.58 4.2 4.2 0 0 1 8.1 1.05 2.8 2.8 0 0 1 .6 5.53z"
            />
            <path
              fill="#cbd5e1"
              d="M16.8 19H7a3.9 3.9 0 0 1-.4-7.78 4.9 4.9 0 0 1 9.45 1.25A3.3 3.3 0 0 1 16.8 19z"
            />
          </svg>
        );
    }
  }

  // Stile Bicolore / Vetro: riempimenti traslucidi stratificati + contorni netti
  if (style === "duotone") {
    switch (condition) {
      case "clear":
        return isDay ? (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="4.6" fill="#f59e0b" fillOpacity="0.28" stroke="#f59e0b" strokeWidth="1.9" />
            <g stroke="#fbbf24" strokeWidth="1.9" strokeLinecap="round">
              <path d="M12 2.4v2M12 19.6v2M4.5 4.5l1.4 1.4M18.1 18.1l1.4 1.4M2.4 12h2M19.6 12h2M4.5 19.5l1.4-1.4M18.1 5.9l1.4-1.4" />
            </g>
          </svg>
        ) : (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#818cf8"
              fillOpacity="0.28"
              stroke="#6366f1"
              strokeWidth="1.9"
              strokeLinejoin="round"
              d="M20.2 13.7A8.3 8.3 0 1 1 10.3 3.8a6.6 6.6 0 0 0 9.9 9.9z"
            />
            <circle cx="17.8" cy="6.2" r="0.9" fill="#f59e0b" />
          </svg>
        );
      case "partly-cloudy":
        return isDay ? (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <circle cx="9" cy="9" r="3.9" fill="#f59e0b" fillOpacity="0.30" stroke="#f59e0b" strokeWidth="1.8" />
            <path
              fill="#94a3b8"
              fillOpacity="0.26"
              stroke="#64748b"
              strokeWidth="1.8"
              strokeLinejoin="round"
              d="M17.6 19H8.2a3.9 3.9 0 0 1-.4-7.78 4.9 4.9 0 0 1 9.45 1.25A3.3 3.3 0 0 1 17.6 19z"
            />
          </svg>
        ) : (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#818cf8"
              fillOpacity="0.28"
              stroke="#6366f1"
              strokeWidth="1.75"
              strokeLinejoin="round"
              d="M14.1 9.6a4 4 0 1 1-4.6-4.6 3.2 3.2 0 0 0 4.6 4.6z"
            />
            <path
              fill="#94a3b8"
              fillOpacity="0.26"
              stroke="#64748b"
              strokeWidth="1.8"
              strokeLinejoin="round"
              d="M17.6 19H8.2a3.9 3.9 0 0 1-.4-7.78 4.9 4.9 0 0 1 9.45 1.25A3.3 3.3 0 0 1 17.6 19z"
            />
          </svg>
        );
      case "rain":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#38bdf8"
              fillOpacity="0.20"
              stroke="#64748b"
              strokeWidth="1.85"
              strokeLinejoin="round"
              d="M17.6 15.2H7.4a3.8 3.8 0 0 1-.4-7.58 4.9 4.9 0 0 1 9.5 1.25A3.2 3.2 0 0 1 17.6 15.2z"
            />
            <path
              stroke="#0ea5e9"
              strokeWidth="1.95"
              strokeLinecap="round"
              d="M8.5 17.8l-1 2.8M12.5 17.8l-1 2.8M16.5 17.8l-1 2.8"
            />
          </svg>
        );
      case "storm":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#64748b"
              fillOpacity="0.28"
              stroke="#475569"
              strokeWidth="1.85"
              strokeLinejoin="round"
              d="M17.6 14.8H7.4a3.8 3.8 0 0 1-.4-7.58 4.9 4.9 0 0 1 9.5 1.25A3.2 3.2 0 0 1 17.6 14.8z"
            />
            <path
              fill="#facc15"
              fillOpacity="0.40"
              stroke="#eab308"
              strokeWidth="1.6"
              strokeLinejoin="round"
              d="M13 13.8l-3 4.4h2.6l-.9 3.4 3.8-4.7h-2.6l1-3.1z"
            />
          </svg>
        );
      case "snow":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#7dd3fc"
              fillOpacity="0.22"
              stroke="#64748b"
              strokeWidth="1.85"
              strokeLinejoin="round"
              d="M17.6 15H7.4a3.8 3.8 0 0 1-.4-7.58 4.9 4.9 0 0 1 9.5 1.25A3.2 3.2 0 0 1 17.6 15z"
            />
            <circle cx="8.5" cy="18.8" r="1.2" fill="#38bdf8" fillOpacity="0.65" stroke="#0ea5e9" strokeWidth="1" />
            <circle cx="12.5" cy="20" r="1.2" fill="#38bdf8" fillOpacity="0.65" stroke="#0ea5e9" strokeWidth="1" />
            <circle cx="16.5" cy="18.8" r="1.2" fill="#38bdf8" fillOpacity="0.65" stroke="#0ea5e9" strokeWidth="1" />
          </svg>
        );
      case "fog":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#94a3b8"
              fillOpacity="0.24"
              stroke="#64748b"
              strokeWidth="1.85"
              strokeLinejoin="round"
              d="M17.6 14.2H7.4a3.8 3.8 0 0 1-.4-7.58 4.9 4.9 0 0 1 9.5 1.25A3.2 3.2 0 0 1 17.6 14.2z"
            />
            <path
              stroke="#94a3b8"
              strokeWidth="1.95"
              strokeLinecap="round"
              d="M5 17.4h14M7.8 20.5h8.4"
            />
          </svg>
        );
      case "cloudy":
      default:
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none">
            <path
              fill="#94a3b8"
              fillOpacity="0.28"
              stroke="#64748b"
              strokeWidth="1.85"
              strokeLinejoin="round"
              d="M17.5 18.8H8.2a4.3 4.3 0 0 1-.4-8.58 5.4 5.4 0 0 1 10.4 1.38A3.6 3.6 0 0 1 17.5 18.8z"
            />
          </svg>
        );
    }
  }

  // Stile Minimal Bold: geometrico monocromatico ad alto contrasto
  if (style === "minimal") {
    switch (condition) {
      case "clear":
        return isDay ? (
          <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <circle cx="12" cy="12" r="5" fill="currentColor" fillOpacity="0.16" />
            <path strokeLinecap="round" d="M12 2.5v1.6M12 19.9v1.6M2.5 12h1.6M19.9 12h1.6" />
          </svg>
        ) : (
          <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="currentColor"
              fillOpacity="0.16"
              d="M20 14.2A8 8 0 1 1 9.8 4a6.4 6.4 0 0 0 10.2 10.2z"
            />
          </svg>
        );
      case "rain":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M17.5 14.5H7.5a3.8 3.8 0 0 1 0-7.6 5 5 0 0 1 9.6 1.2 3.2 3.2 0 0 1 .4 6.4z" />
            <path strokeLinecap="round" d="M9 18l-1 2.5M15 18l-1 2.5" />
          </svg>
        );
      case "storm":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path strokeLinecap="round" strokeLinejoin="round" d="M17.5 14H7.5a3.8 3.8 0 0 1 0-7.6 5 5 0 0 1 9.6 1.2 3.2 3.2 0 0 1 .4 6.4z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 14l-2.5 4h3l-1.5 3.5" />
          </svg>
        );
      case "snow":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path strokeLinecap="round" d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />
          </svg>
        );
      case "fog":
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path strokeLinecap="round" d="M4.5 9h15M3.5 13h17M6.5 17h11" />
          </svg>
        );
      case "partly-cloudy":
      case "cloudy":
      default:
        return (
          <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="currentColor"
              fillOpacity="0.16"
              d="M17.5 18H7.8a4.2 4.2 0 0 1 0-8.4 5.2 5.2 0 0 1 9.9 1.4 3.5 3.5 0 0 1-.2 7z"
            />
          </svg>
        );
    }
  }

  // Stile Lineare Classico
  switch (condition) {
    case "clear":
      return isDay ? (
        <svg
          className={`${className} ${monoInherit ? "" : "text-amber-400"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <circle cx="12" cy="12" r="4" />
          <path
            strokeLinecap="round"
            d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
          />
        </svg>
      ) : (
        <svg
          className={`${className} ${monoInherit ? "" : "text-indigo-300"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
          />
        </svg>
      );

    case "rain":
    case "storm":
      return (
        <svg
          className={`${className} ${monoInherit ? "" : "text-sky-400"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17.5 15H9a4.5 4.5 0 1 1 .9-8.9A5.5 5.5 0 0 1 20.5 9a4 4 0 0 1-3 6zM9 18l-1 3m4-3-1 3m4-3-1 3"
          />
        </svg>
      );

    case "snow":
      return (
        <svg
          className={`${className} ${monoInherit ? "" : "text-cyan-300"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            d="M12 2v20M2 12h20m-2.93-7.07L4.93 19.07m0-14.14 14.14 14.14"
          />
        </svg>
      );

    case "partly-cloudy":
    case "fog":
    case "cloudy":
    default:
      return (
        <svg
          className={`${className} ${monoInherit ? "" : "text-amber-400"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17.5 19H9a5 5 0 1 1 .9-9.9A6 6 0 0 1 21 12a4.5 4.5 0 0 1-3.5 7z"
          />
        </svg>
      );
  }
};
