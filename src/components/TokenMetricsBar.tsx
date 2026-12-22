import type { CompressionMetrics } from "../types/tokenzip";

interface TokenMetricsBarProps {
  metrics: CompressionMetrics | null;
  liveOriginalTokens: number | null;
}

function formatInt(value: number): string {
  return new Intl.NumberFormat("es-CL").format(value);
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

export function TokenMetricsBar({
  metrics,
  liveOriginalTokens,
}: TokenMetricsBarProps) {
  const before = metrics ? metrics.tokensBefore : liveOriginalTokens;
  const after = metrics ? metrics.tokensAfter : null;
  const saved = metrics ? metrics.tokensSaved : null;
  const percent = metrics ? metrics.savingsPercent : null;

  const afterRatio =
    metrics && metrics.tokensBefore > 0
      ? Math.max(0, Math.min(100, (metrics.tokensAfter / metrics.tokensBefore) * 100))
      : 0;

  const isSavingsPositive = saved !== null && saved > 0;
  const isNeutralOrNegative = saved !== null && saved <= 0;

  return (
    <section
      id="metricas"
      aria-labelledby="metricas-titulo"
      className="bg-white dark:bg-[#14171F] border border-slate-200/80 dark:border-white/[0.08] rounded-[24px] p-6 sm:p-8 shadow-[0_2px_16px_rgba(15,23,42,0.04)] dark:shadow-none transition-colors"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-6">
        <div>
          <h2
            id="metricas-titulo"
            className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50"
          >
            Conteo de tokens y ahorro
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Medido con countTokens del SDK de Gemini
          </p>
        </div>

        {metrics && (
          <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>{formatInt(metrics.tokensBefore)}</span>
            <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
              →
            </span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              {formatInt(metrics.tokensAfter)}
            </span>
            <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span>
              {metrics.savingsPercent >= 0
                ? `${formatPercent(metrics.savingsPercent)}% menos`
                : `${formatPercent(Math.abs(metrics.savingsPercent))}% más`}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pb-6 border-b border-slate-100 dark:border-white/[0.07]">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tokens antes
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 font-mono tabular-nums">
            {before !== null ? formatInt(before) : "—"}
          </div>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tokens después
          </div>
          <div className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 font-mono tabular-nums">
            {after !== null ? formatInt(after) : "—"}
          </div>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Tokens ahorrados
          </div>
          <div
            className={`mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums ${
              isSavingsPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : isNeutralOrNegative
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-900 dark:text-slate-50"
            }`}
          >
            {saved !== null ? formatInt(Math.max(0, saved)) : "—"}
          </div>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Porcentaje de ahorro
          </div>
          <div
            className={`mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums ${
              isSavingsPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : isNeutralOrNegative
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-900 dark:text-slate-50"
            }`}
          >
            {percent !== null ? `${formatPercent(Math.max(0, percent))}%` : "—"}
          </div>
        </div>
      </div>

      <div className="pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2.5">
          <span className="font-medium">Comparación visual de tamaño</span>
          <span className="font-mono tabular-nums">
            {metrics
              ? `Resultado ocupa ${formatPercent(afterRatio)}% del original`
              : "Comprime un texto para calcular la reducción"}
          </span>
        </div>

        <div
          className="relative h-3.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden"
          role="progressbar"
          aria-label="Proporción de tokens después respecto al original"
          aria-valuenow={metrics ? Math.round(afterRatio) : 0}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {metrics && (
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isSavingsPositive
                  ? "bg-emerald-500 dark:bg-emerald-400"
                  : "bg-amber-500 dark:bg-amber-400"
              }`}
              style={{ width: `${Math.max(2, afterRatio)}%` }}
            />
          )}
        </div>

        {metrics && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-2">
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${
                    isSavingsPositive
                      ? "bg-emerald-500 dark:bg-emerald-400"
                      : "bg-amber-500 dark:bg-amber-400"
                  }`}
                  aria-hidden="true"
                />
                <span>Comprimido: {formatInt(metrics.tokensAfter)} tokens</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600"
                  aria-hidden="true"
                />
                <span>
                  {isSavingsPositive
                    ? `Ahorrado: ${formatInt(metrics.tokensSaved)} tokens`
                    : "Sin reducción neta en este formato"}
                </span>
              </span>
            </div>
            <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
              Base original: {formatInt(metrics.tokensBefore)} tokens (100%)
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
