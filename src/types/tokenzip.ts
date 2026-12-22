export type OutputFormat =
  | "pseudo"
  | "json"
  | "yaml"
  | "kv"
  | "java"
  | "python"
  | "typescript"
  | "go";

export interface FormatOption {
  id: OutputFormat;
  label: string;
  shortLabel: string;
  hint: string;
}

export const FORMAT_OPTIONS: FormatOption[] = [
  {
    id: "pseudo",
    label: "Pseudo-código",
    shortLabel: "Pseudo-código (EN)",
    hint: "En inglés compacto: bloques breves, flechas y listas concisas.",
  },
  {
    id: "json",
    label: "JSON mínimo",
    shortLabel: "JSON mínimo (EN)",
    hint: "En inglés compacto: JSON minificado en una línea con claves cortas.",
  },
  {
    id: "yaml",
    label: "YAML mínimo",
    shortLabel: "YAML mínimo (EN)",
    hint: "En inglés compacto: jerarquía limpia sin comillas innecesarias.",
  },
  {
    id: "kv",
    label: "Clave=valor",
    shortLabel: "Clave=valor (EN)",
    hint: "En inglés compacto: pares KEY=val ultracompactos por línea.",
  },
  {
    id: "java",
    label: "Java compacto",
    shortLabel: "Java (EN)",
    hint: "En inglés compacto: record o clase Java concisa sin boilerplate.",
  },
  {
    id: "python",
    label: "Python compacto",
    shortLabel: "Python (EN)",
    hint: "En inglés compacto: diccionarios, tuplas y pasos breves en Python.",
  },
  {
    id: "typescript",
    label: "TypeScript",
    shortLabel: "TypeScript (EN)",
    hint: "En inglés compacto: objeto literal y funciones concisas en TS.",
  },
  {
    id: "go",
    label: "Go compacto",
    shortLabel: "Go (EN)",
    hint: "En inglés compacto: struct y pasos compactos en lenguaje Go.",
  },
];

export interface CompressionMetrics {
  tokensBefore: number;
  tokensAfter: number;
  tokensSaved: number;
  savingsPercent: number;
}

export interface VerificationResult {
  summary: string;
  isComplete: boolean;
}

export interface HistoryItem {
  id: string;
  createdAt: number;
  format: OutputFormat;
  originalText: string;
  compressedText: string;
  metrics: CompressionMetrics;
  verification?: VerificationResult;
}
