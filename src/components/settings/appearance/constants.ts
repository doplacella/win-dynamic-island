export type AppearanceSubtab = "theme" | "surface" | "effects" | "motion";

export interface NotchAcrylicStatus {
  supported: boolean;
  active: boolean;
  backend: string;
  reason: string;
}

export const APPEARANCE_SUBTABS: {
  id: AppearanceSubtab;
  label: string;
  title: string;
}[] = [
  {
    id: "theme",
    label: "Tema & Stile",
    title: "Tema, Stile superficie e Colore d'accento",
  },
  {
    id: "surface",
    label: "Trasparenza & Ombra",
    title: "Trasparenza barra, visibilità icone e Ombra",
  },
  {
    id: "effects",
    label: "Effetti GPU",
    title: "Vetro, Acrylic nativo ed effetti GPU",
  },
  {
    id: "motion",
    label: "Animazione",
    title: "Animazione di espansione e fisica Motion",
  },
];
