import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Eraser,
  FileText,
  Loader2,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { HistoryPanel } from "./components/HistoryPanel";
import { TokenMetricsBar } from "./components/TokenMetricsBar";
import { SAMPLE_ARCHITECTURE_TEXT } from "./data/sampleArchitectureText";
import {
  FORMAT_OPTIONS,
  type CompressionMetrics,
  type HistoryItem,
  type OutputFormat,
  type VerificationResult,
} from "./types/tokenzip";
import {
  clearHistoryStorage,
  loadHistory,
  prependHistoryItem,
  removeHistoryItem,
  updateHistoryItemVerification,
} from "./utils/storage";

type ThemeMode = "light" | "dark";
const THEME_STORAGE_KEY = "tokenzip_theme_v1";

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
    if (
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      return "dark";
    }
  } catch {
    // Fallback to light
  }
  return "dark";
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [originalText, setOriginalText] = useState("");
  const [format, setFormat] = useState<OutputFormat>("pseudo");
  const [compressedText, setCompressedText] = useState("");
  const [metrics, setMetrics] = useState<CompressionMetrics | null>(null);
  const [liveOriginalTokens, setLiveOriginalTokens] = useState<number | null>(
    null
  );
  const [isCountingOriginal, setIsCountingOriginal] = useState(false);

  const [isCompressing, setIsCompressing] = useState(false);
  const [compressError, setCompressError] = useState<string | null>(null);

  const [isVerifying, setIsVerifying] = useState(false);
  const [verification, setVerification] = useState<VerificationResult | null>(
    null
  );
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);

  const copyTimeoutRef = useRef<number | null>(null);
  const countAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const isDark = theme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      if (countAbortRef.current) {
        countAbortRef.current.abort();
      }
    };
  }, []);

  // Debounced token counting on original text via Gemini countTokens endpoint
  useEffect(() => {
    const trimmed = originalText.trim();
    if (!trimmed) {
      setLiveOriginalTokens(null);
      setIsCountingOriginal(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      if (countAbortRef.current) {
        countAbortRef.current.abort();
      }
      const controller = new AbortController();
      countAbortRef.current = controller;
      setIsCountingOriginal(true);

      try {
        const res = await fetch("/api/count-tokens", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: trimmed }),
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { totalTokens?: number };
        if (typeof data.totalTokens === "number") {
          setLiveOriginalTokens(data.totalTokens);
        }
      } catch {
        // Ignore aborted or transient live-count errors
      } finally {
        if (!controller.signal.aborted) {
          setIsCountingOriginal(false);
        }
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [originalText]);

  const activeFormatOption =
    FORMAT_OPTIONS.find((opt) => opt.id === format) ?? FORMAT_OPTIONS[0];

  function handleToggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  function handleLoadSample() {
    setOriginalText(SAMPLE_ARCHITECTURE_TEXT);
    setCompressedText("");
    setMetrics(null);
    setVerification(null);
    setCompressError(null);
    setVerifyError(null);
    setActiveHistoryId(null);
  }

  function handleClearAll() {
    setOriginalText("");
    setCompressedText("");
    setMetrics(null);
    setLiveOriginalTokens(null);
    setVerification(null);
    setCompressError(null);
    setVerifyError(null);
    setActiveHistoryId(null);
  }

  async function handleCompress() {
    const text = originalText.trim();
    if (!text || isCompressing) return;

    setIsCompressing(true);
    setCompressError(null);
    setVerification(null);
    setVerifyError(null);

    try {
      const response = await fetch("/api/compress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, format }),
      });

      const data = await response.json();

      if (!response.ok) {
        setCompressError(
          data?.error || "No se pudo comprimir el texto. Inténtalo de nuevo."
        );
        return;
      }

      const nextMetrics: CompressionMetrics = {
        tokensBefore: data.tokensBefore,
        tokensAfter: data.tokensAfter,
        tokensSaved: data.tokensSaved,
        savingsPercent: data.savingsPercent,
      };

      setCompressedText(data.compressedText);
      setMetrics(nextMetrics);
      setLiveOriginalTokens(data.tokensBefore);

      const newItem: HistoryItem = {
        id:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
        format,
        originalText: text,
        compressedText: data.compressedText,
        metrics: nextMetrics,
      };

      setHistory((prev) => prependHistoryItem(prev, newItem));
      setActiveHistoryId(newItem.id);
    } catch {
      setCompressError("Error de conexión con el servidor al comprimir.");
    } finally {
      setIsCompressing(false);
    }
  }

  async function handleVerify() {
    const original = originalText.trim();
    const compressed = compressedText.trim();
    if (!original || !compressed || isVerifying) return;

    setIsVerifying(true);
    setVerifyError(null);

    try {
      const response = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ original, compressed }),
      });

      const data = await response.json();
      if (!response.ok) {
        setVerifyError(
          data?.error || "No se pudo verificar el significado."
        );
        return;
      }

      const result: VerificationResult = {
        summary: data.summary,
        isComplete: Boolean(data.isComplete),
      };
      setVerification(result);

      if (activeHistoryId) {
        setHistory((prev) =>
          updateHistoryItemVerification(prev, activeHistoryId, result)
        );
      }
    } catch {
      setVerifyError("Error de conexión al verificar el significado.");
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleCopy() {
    if (!compressedText) return;
    try {
      await navigator.clipboard.writeText(compressedText);
      setCopied(true);
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setCompressError("No se pudo copiar al portapapeles en este navegador.");
    }
  }

  function handleSelectHistory(item: HistoryItem) {
    setOriginalText(item.originalText);
    setFormat(item.format);
    setCompressedText(item.compressedText);
    setMetrics(item.metrics);
    setLiveOriginalTokens(item.metrics.tokensBefore);
    setVerification(item.verification ?? null);
    setCompressError(null);
    setVerifyError(null);
    setActiveHistoryId(item.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleRemoveHistory(id: string) {
    setHistory((prev) => removeHistoryItem(prev, id));
    if (activeHistoryId === id) {
      setActiveHistoryId(null);
    }
  }

  function handleClearHistory() {
    setHistory(clearHistoryStorage());
    setActiveHistoryId(null);
  }

  const charCount = originalText.length;
  const formattedCharCount = new Intl.NumberFormat("es-CL").format(charCount);
  const formattedLiveTokens =
    liveOriginalTokens !== null
      ? new Intl.NumberFormat("es-CL").format(liveOriginalTokens)
      : null;

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#090B10] text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
      <header className="border-b border-slate-200/80 dark:border-white/[0.08] bg-[#F5F5F7]/85 dark:bg-[#090B10]/85 backdrop-blur-xl sticky top-0 z-20 transition-colors">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#compresor"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
          >
            TokenZip — Texto a Código
          </a>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-500 dark:text-slate-400"
          >
            <a
              href="#compresor"
              className="hover:text-slate-900 dark:hover:text-slate-50 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Compresor
            </a>
            <a
              href="#metricas"
              className="hover:text-slate-900 dark:hover:text-slate-50 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Métricas
            </a>
            <a
              href="#historial"
              className="hover:text-slate-900 dark:hover:text-slate-50 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Historial
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={
                theme === "dark"
                  ? "Cambiar a modo claro"
                  : "Cambiar a modo oscuro"
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#14171F] hover:bg-slate-100 dark:hover:bg-[#1D212C] border border-slate-200/90 dark:border-white/[0.1] rounded-full shadow-xs dark:shadow-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>Modo claro</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  <span>Modo oscuro</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-5 sm:px-8 py-10 sm:py-12 space-y-8">
        <section className="space-y-3">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-950 dark:text-slate-50 text-balance leading-tight">
            Convierte texto extenso en código compacto
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
            Traduce tus instrucciones o prompts al inglés y comprímelos al
            formato de código que elijas, conservando nombres propios, cifras,
            unidades y restricciones con el menor gasto de tokens posible.
          </p>
        </section>

        {/* Format selector + primary action */}
        <section
          aria-label="Opciones de compresión"
          className="flex flex-col xl:flex-row xl:items-center justify-between gap-5"
        >
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Formato de salida
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {activeFormatOption.hint}
              </span>
            </div>

            <div
              role="group"
              aria-label="Selector de formato de salida"
              className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/75 dark:bg-[#14171F] border border-slate-200/80 dark:border-white/[0.08] rounded-2xl transition-colors"
            >
              {FORMAT_OPTIONS.map((option) => {
                const isSelected = format === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setFormat(option.id)}
                    title={option.hint}
                    className={`px-3.5 py-2 text-xs sm:text-[13px] font-medium rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? "bg-white dark:bg-[#232836] text-slate-950 dark:text-white shadow-xs dark:shadow-none"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCompress}
            disabled={!originalText.trim() || isCompressing}
            className="inline-flex items-center justify-center gap-2 px-7 py-3 min-h-[46px] text-sm font-semibold text-white bg-[#0071E3] hover:bg-[#0077ED] dark:bg-[#0A84FF] dark:hover:bg-[#3395FF] disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-white/[0.08] dark:disabled:text-slate-500 rounded-full shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed self-start xl:self-end"
          >
            {isCompressing ? (
              <>
                <Loader2
                  className="w-4 h-4 animate-spin"
                  aria-hidden="true"
                />
                <span>Comprimiendo...</span>
              </>
            ) : (
              <>
                <span>Comprimir</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </section>

        {/* Dual-pane editor & output */}
        <section
          id="compresor"
          aria-label="Área de texto original y resultado"
          className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-stretch"
        >
          {/* Left pane: Original text */}
          <div className="flex flex-col bg-white dark:bg-[#14171F] border border-slate-200/80 dark:border-white/[0.08] rounded-[24px] overflow-hidden shadow-[0_2px_16px_rgba(15,23,42,0.04)] dark:shadow-none focus-within:border-[#0071E3]/60 dark:focus-within:border-[#0A84FF]/60 transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 dark:border-white/[0.07]">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 min-w-0">
                <label
                  htmlFor="original-input"
                  className="text-sm font-semibold text-slate-900 dark:text-slate-50 whitespace-nowrap"
                >
                  Texto original
                </label>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                  {formattedCharCount} car.
                  {formattedLiveTokens !== null && (
                    <>
                      <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      {formattedLiveTokens} tokens
                    </>
                  )}
                  {isCountingOriginal && formattedLiveTokens === null && (
                    <>
                      <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      contando...
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ejemplo</span>
                </button>

                {(originalText || compressedText) && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.07] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Limpiar</span>
                  </button>
                )}
              </div>
            </div>

            <textarea
              id="original-input"
              value={originalText}
              onChange={(e) => {
                setOriginalText(e.target.value);
                setCompressError(null);
              }}
              placeholder="Pega aquí instrucciones, prompts, descripciones o especificaciones largas en lenguaje natural..."
              spellCheck={false}
              className="flex-1 w-full min-h-[360px] lg:min-h-[440px] p-6 bg-transparent text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-y focus:outline-none custom-scrollbar"
            />
          </div>

          {/* Right pane: Compressed output */}
          <div className="flex flex-col bg-white dark:bg-[#14171F] border border-slate-200/80 dark:border-white/[0.08] rounded-[24px] overflow-hidden shadow-[0_2px_16px_rgba(15,23,42,0.04)] dark:shadow-none transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 dark:border-white/[0.07]">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 whitespace-nowrap">
                  Resultado compacto
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  · {activeFormatOption.shortLabel}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleVerify}
                  disabled={!compressedText || isVerifying || isCompressing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] disabled:opacity-40 disabled:pointer-events-none rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isVerifying ? (
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isVerifying ? "Verificando..." : "Verificar significado"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!compressedText}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.07] dark:hover:bg-white/[0.12] disabled:opacity-40 disabled:pointer-events-none rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check
                        className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <span className="text-emerald-700 dark:text-emerald-300">
                        Copiado
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar resultado</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-[360px] lg:min-h-[440px] p-6 overflow-auto custom-scrollbar flex flex-col">
              {isCompressing ? (
                <div className="space-y-3.5 animate-pulse" aria-live="polite">
                  <div className="h-3.5 bg-slate-200 dark:bg-white/[0.08] rounded-full w-3/4" />
                  <div className="h-3.5 bg-slate-200 dark:bg-white/[0.08] rounded-full w-5/6" />
                  <div className="h-3.5 bg-slate-200 dark:bg-white/[0.08] rounded-full w-2/3" />
                  <div className="h-3.5 bg-slate-200 dark:bg-white/[0.08] rounded-full w-4/5" />
                  <div className="h-3.5 bg-slate-200 dark:bg-white/[0.08] rounded-full w-1/2" />
                </div>
              ) : compressError ? (
                <div
                  role="alert"
                  className="m-auto max-w-md text-center space-y-2.5 py-6"
                >
                  <AlertTriangle
                    className="w-6 h-6 text-rose-500 dark:text-rose-400 mx-auto"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-rose-600 dark:text-rose-300">
                    {compressError}
                  </p>
                </div>
              ) : compressedText ? (
                <pre className="font-mono text-[13px] sm:text-[13.5px] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                  <code>{compressedText}</code>
                </pre>
              ) : (
                <div className="m-auto max-w-sm text-center space-y-3.5 py-8">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    El resultado compacto aparecerá aquí listo para copiar.
                  </p>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Elige cualquier formato (Pseudo-código, JSON, YAML, Java,
                    Python, TypeScript o Go) y pulsa Comprimir.
                  </p>
                  {!originalText && (
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0071E3] dark:text-[#4CA6FF] bg-blue-50 hover:bg-blue-100/80 dark:bg-[#0A84FF]/15 dark:hover:bg-[#0A84FF]/25 rounded-full transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Probar con texto de ejemplo</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {(isVerifying || verification || verifyError) && (
              <div
                aria-live="polite"
                className="px-6 py-3.5 border-t border-slate-100 dark:border-white/[0.07] bg-slate-50/80 dark:bg-white/[0.03] text-xs flex items-start gap-2.5"
              >
                {isVerifying ? (
                  <>
                    <Loader2
                      className="w-4 h-4 text-slate-500 dark:text-slate-400 animate-spin shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="text-slate-600 dark:text-slate-300">
                      Comparando texto original y versión comprimida con Gemini...
                    </span>
                  </>
                ) : verifyError ? (
                  <>
                    <AlertTriangle
                      className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="text-rose-600 dark:text-rose-300">
                      {verifyError}
                    </span>
                  </>
                ) : verification ? (
                  <>
                    {verification.isComplete ? (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <p
                      className={
                        verification.isComplete
                          ? "text-emerald-700 dark:text-emerald-300 leading-relaxed font-medium"
                          : "text-amber-700 dark:text-amber-300 leading-relaxed font-medium"
                      }
                    >
                      {verification.summary}
                    </p>
                  </>
                ) : null}
              </div>
            )}
          </div>
        </section>

        {/* Token counts & visual savings bar */}
        <TokenMetricsBar
          metrics={metrics}
          liveOriginalTokens={liveOriginalTokens}
        />

        {/* Local history (last 10) */}
        <HistoryPanel
          items={history}
          activeId={activeHistoryId}
          onSelect={handleSelectHistory}
          onRemove={handleRemoveHistory}
          onClearAll={handleClearHistory}
        />
      </main>
    </div>
  );
}
