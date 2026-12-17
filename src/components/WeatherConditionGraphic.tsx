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
