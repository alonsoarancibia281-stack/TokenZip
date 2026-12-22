import { RotateCcw, Trash2 } from "lucide-react";
import { FORMAT_OPTIONS, type HistoryItem } from "../types/tokenzip";

interface HistoryPanelProps {
  items: HistoryItem[];
  activeId: string | null;
  onSelect: (item: HistoryItem) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

function getFormatLabel(formatId: string): string {
  return (
    FORMAT_OPTIONS.find((opt) => opt.id === formatId)?.label ?? formatId
  );
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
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

export function HistoryPanel({
  items,
  activeId,
  onSelect,
  onRemove,
  onClearAll,
}: HistoryPanelProps) {
  return (
    <section
      id="historial"
      aria-labelledby="historial-titulo"
      className="bg-white dark:bg-[#14171F] border border-slate-200/80 dark:border-white/[0.08] rounded-[24px] overflow-hidden shadow-[0_2px_16px_rgba(15,23,42,0.04)] dark:shadow-none transition-colors"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 sm:px-8 py-5 border-b border-slate-100 dark:border-white/[0.07]">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2
            id="historial-titulo"
            className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50"
          >
            Historial reciente
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {items.length} / 10 guardadas · Almacenamiento local
          </span>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/[0.07] hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Borrar historial</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="px-6 sm:px-8 py-12 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Aún no hay conversiones guardadas en este navegador.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-500 mt-1.5">
            Las últimas 10 compresiones se guardarán automáticamente de forma
            local.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
          {items.map((item) => {
            const isActive = item.id === activeId;
            return (
              <li
                key={item.id}
                className={`px-6 sm:px-8 py-4 sm:py-5 transition-colors ${
                  isActive
                    ? "bg-blue-50/70 dark:bg-blue-500/[0.08]"
                    : "hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {getFormatLabel(item.format)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDate(item.createdAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatInt(item.metrics.tokensBefore)} →{" "}
                        {formatInt(item.metrics.tokensAfter)} tokens
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          item.metrics.savingsPercent > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {formatPercent(Math.max(0, item.metrics.savingsPercent))}% ahorro
                      </span>
                    </div>

                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 truncate">
                      {item.originalText}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelect(item)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Cargar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      aria-label="Eliminar conversión del historial"
                      className="inline-flex items-center justify-center w-9 h-9 text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-full transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
