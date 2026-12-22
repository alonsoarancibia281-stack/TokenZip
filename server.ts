import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = "gemini-3.5-flash-lite";
const MAX_TEXT_CHARS = 100_000;

type FormatKey = "pseudo" | "json" | "yaml" | "kv" | "java" | "python" | "typescript" | "go";

interface FormatSpec {
  label: string;
  rules: string;
}

const FORMAT_INSTRUCTIONS: Record<FormatKey, FormatSpec> = {
  pseudo: {
    label: "Pseudo-código compacto (EN)",
    rules:
      "Escribe TODO en INGLÉS ultra compacto estilo pseudo-código/DSL: claves cortas en inglés (ej. proj, loc, req, mat, steps), operadores concisos (<=, >=, !=, ->, +), abreviaturas inglesas claras (max, min, incl, req, approx, est), listas inline [a, b] cuando ahorre tokens y pasos numerados en orden (1., 2., ...).",
  },
  json: {
    label: "JSON mínimo (EN)",
    rules:
      "Escribe TODO en INGLÉS usando JSON válido MINIFICADO en una sola línea (sin espacios después de ':' o ',' ni indentación), claves abreviadas muy cortas en inglés (ej. p, loc, req, ban, steps) y valores concisos en inglés sin relleno.",
  },
  yaml: {
    label: "YAML mínimo (EN)",
    rules:
      "Escribe TODO en INGLÉS usando YAML válido mínimo: sin comillas innecesarias, listas compactas con '-', flujo inline [a, b] cuando ahorre tokens, claves cortas en inglés y orden exacto de pasos.",
  },
  kv: {
    label: "Clave=valor abreviado (EN)",
    rules:
      "Escribe TODO en INGLÉS usando líneas breves formato KEY=val (ej. PROJ=..., LOC=..., BAN=..., S1=..., S2=...), separando múltiples elementos con '|' o ';', con abreviaturas inglesas claras e inequívocas.",
  },
  java: {
    label: "Java compacto (EN)",
    rules:
      "Convierte y traduce el contenido a Java moderno en INGLÉS lo más compacto posible (record/class conciso, constantes o var, List.of(...), identificadores y literales breves en inglés, sin getters/setters ni Javadoc ni imports redundantes). Conserva intactos los nombres propios, cifras, unidades, restricciones y orden exacto con el mínimo de tokens.",
  },
  python: {
    label: "Python compacto (EN)",
    rules:
      "Convierte y traduce el contenido a Python en INGLÉS lo más compacto posible (dict/tuplas o funciones breves en inglés, sin docstrings ni imports innecesarios, claves y textos cortos). Conserva todos los nombres propios, números, unidades, restricciones y orden de pasos con el mínimo de tokens.",
  },
  typescript: {
    label: "TypeScript compacto (EN)",
    rules:
      "Convierte y traduce el contenido a TypeScript en INGLÉS lo más compacto posible (const con objeto literal conciso o funciones flecha breves en inglés, sin interfaces redundantes ni JSDoc, claves y valores cortos). Conserva todos los nombres propios, cifras, unidades, restricciones y orden de pasos gastando los mínimos tokens.",
  },
  go: {
    label: "Go compacto (EN)",
    rules:
      "Convierte y traduce el contenido a Go en INGLÉS lo más compacto posible (struct o literales compuestos concisos e identificadores/textos breves en inglés, sin package/imports ni comentarios de relleno). Conserva todos los nombres propios, cifras, unidades, restricciones y orden de pasos con el mínimo de tokens.",
  },
};

function isFormatKey(value: string): value is FormatKey {
  return (
    value === "pseudo" ||
    value === "json" ||
    value === "yaml" ||
    value === "kv" ||
    value === "java" ||
    value === "python" ||
    value === "typescript" ||
    value === "go"
  );
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    const err = new Error("GEMINI_API_KEY no configurada en el servidor.");
    err.name = "MissingApiKeyError";
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

interface InteractionStepContent {
  type?: string;
  text?: string;
}

interface InteractionStep {
  type?: string;
  content?: InteractionStepContent[];
}

interface InteractionLike {
  output_text?: string;
  steps?: InteractionStep[];
}

function extractInteractionText(interaction: InteractionLike | null | undefined): string {
  if (typeof interaction?.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  if (Array.isArray(interaction?.steps)) {
    const parts: string[] = [];
    for (const step of interaction.steps) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item?.type === "text" && typeof item.text === "string") {
            parts.push(item.text);
          }
        }
      }
    }
    if (parts.length > 0) {
      return parts.join("");
    }
  }
  return "";
}

function stripOuterCodeFences(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/);
  if (match && typeof match[1] === "string") {
    return match[1].trim();
  }
  return trimmed;
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const errObj = error as { name?: string; message?: string; status?: number; statusCode?: number } | null;
  if (errObj?.name === "MissingApiKeyError") {
    return {
      status: 500,
      message: "Falta configurar GEMINI_API_KEY en el panel Settings > Secrets.",
    };
  }
  const msg = String(errObj?.message || "");
  const statusCode = Number(errObj?.status || errObj?.statusCode || 0);

  if (statusCode === 400 || msg.includes("API_KEY_INVALID")) {
    return {
      status: 400,
      message: "Solicitud o clave API inválida. Verifica GEMINI_API_KEY en Settings > Secrets.",
    };
  }
  if (statusCode === 403 || msg.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message: "Permiso denegado por Gemini API. Revisa tu clave en Settings > Secrets.",
    };
  }
  if (statusCode === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Límite de cuota alcanzado. Espera unos segundos e intenta de nuevo.",
    };
  }
  return {
    status: 500,
    message: "Error al comunicarse con Gemini. Inténtalo nuevamente.",
  };
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));

  app.post("/api/count-tokens", async (req, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text : "";
      if (!text.trim()) {
        return res.json({ totalTokens: 0 });
      }
      if (text.length > MAX_TEXT_CHARS) {
        return res.status(400).json({ error: "El texto excede el límite permitido." });
      }

      const ai = getAiClient();
      const result = await ai.models.countTokens({
        model: GEMINI_MODEL,
        contents: text,
      });

      return res.json({ totalTokens: result.totalTokens ?? 0 });
    } catch (error) {
      const mapped = mapGeminiError(error);
      return res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/compress", async (req, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const formatKey = typeof req.body?.format === "string" ? req.body.format : "pseudo";

      if (!text) {
        return res.status(400).json({ error: "Pega un texto original antes de comprimir." });
      }
      if (text.length > MAX_TEXT_CHARS) {
        return res.status(400).json({ error: "El texto excede el límite máximo de caracteres." });
      }
      if (!isFormatKey(formatKey)) {
        return res.status(400).json({ error: "Formato de salida no válido." });
      }

      const formatSpec = FORMAT_INSTRUCTIONS[formatKey];
      const ai = getAiClient();

      const systemInstruction = [
        "Eres un compilador semántico multilingüe de compresión de prompts e instrucciones.",
        "Tu única tarea es traducir al INGLÉS y comprimir el texto del usuario en una representación compacta tipo código que conserve el 100% del significado gastando la menor cantidad posible de tokens.",
        "REGLAS ESTRICTAS:",
        "1. Traduce todo el texto descriptivo, instrucciones, claves e identificadores al INGLÉS compacto (el inglés consume menos tokens).",
        "2. Elimina todo relleno, saludos, cortesías, conectores redundantes y verbosidad.",
        "3. Usa abreviaturas inglesas claras e inequívocas, listas compactas y claves muy cortas.",
        "4. Quita repeticiones fusionando ideas duplicadas.",
        "5. MANTÉN intactos en su forma original: nombres propios de personas/entidades/lugares, códigos normativos (ej. NCh 433, CES, H30, IFC 4), direcciones, números exactos, unidades de medida, fechas, restricciones, condiciones lógicas y el orden exacto de los pasos.",
        "6. NUNCA inventes datos ni borres información, requisitos o matices relevantes.",
        `7. Formato obligatorio (${formatSpec.label}): ${formatSpec.rules}`,
        "8. Responde ÚNICAMENTE con el resultado comprimido en inglés, sin explicaciones, sin títulos extra y sin bloques de código Markdown (no uses ```).",
      ].join("\n");

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: text,
        system_instruction: systemInstruction,
        store: false,
      });

      const rawOutput = extractInteractionText(interaction);
      const compressedText = stripOuterCodeFences(rawOutput);

      if (!compressedText) {
        return res.status(502).json({ error: "Gemini no devolvió contenido comprimido." });
      }

      const [beforeCount, afterCount] = await Promise.all([
        ai.models.countTokens({ model: GEMINI_MODEL, contents: text }),
        ai.models.countTokens({ model: GEMINI_MODEL, contents: compressedText }),
      ]);

      const tokensBefore = beforeCount.totalTokens ?? 0;
      const tokensAfter = afterCount.totalTokens ?? 0;
      const tokensSaved = tokensBefore - tokensAfter;
      const savingsPercent =
        tokensBefore > 0 ? Math.round(((tokensBefore - tokensAfter) / tokensBefore) * 1000) / 10 : 0;

      return res.json({
        compressedText,
        tokensBefore,
        tokensAfter,
        tokensSaved,
        savingsPercent,
        format: formatKey,
      });
    } catch (error) {
      const mapped = mapGeminiError(error);
      return res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/verify", async (req, res) => {
    try {
      const original = typeof req.body?.original === "string" ? req.body.original.trim() : "";
      const compressed = typeof req.body?.compressed === "string" ? req.body.compressed.trim() : "";

      if (!original || !compressed) {
        return res
          .status(400)
          .json({ error: "Se requieren el texto original y el resultado comprimido para verificar." });
      }
      if (original.length > MAX_TEXT_CHARS || compressed.length > MAX_TEXT_CHARS) {
        return res.status(400).json({ error: "El contenido excede el límite permitido." });
      }

      const ai = getAiClient();

      const systemInstruction = [
        "Eres un verificador estricto de fidelidad semántica.",
        "Compara el TEXTO ORIGINAL (en español u otro idioma) con la VERSIÓN COMPRIMIDA (traducida al inglés compacto).",
        "Evalúa la equivalencia semántica entre ambos idiomas: traducir conceptos al inglés abreviado NO es omisión si el significado permanece completo.",
        "Comprueba si falta algún dato importante: nombres propios, cifras, unidades, fechas, restricciones, excepciones, requisitos o pasos del proceso.",
        "Responde en ESPAÑOL y en UNA SOLA LÍNEA breve (máximo 28 palabras), sin saltos de línea ni Markdown.",
        "Si todo lo importante está presente (aunque traducido y abreviado), responde exactamente: Completo: conserva todos los datos clave, cifras, restricciones y orden de pasos.",
        "Si falta algo importante, empieza exactamente con 'Falta:' seguido de la lista breve de lo que se omitió o alteró.",
      ].join("\n");

      const prompt = `TEXTO ORIGINAL:\n${original}\n\nVERSIÓN COMPRIMIDA:\n${compressed}`;

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: prompt,
        system_instruction: systemInstruction,
        store: false,
      });

      const raw = extractInteractionText(interaction)
        .replace(/\r?\n+/g, " ")
        .trim();

      if (!raw) {
        return res.status(502).json({ error: "No se pudo obtener respuesta de verificación." });
      }

      const isComplete = !raw.toLowerCase().startsWith("falta:");

      return res.json({
        summary: raw,
        isComplete,
      });
    } catch (error) {
      const mapped = mapGeminiError(error);
      return res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*splat}", (_req, res) => {
      const indexPath = path.join(distPath, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Aplicación no compilada.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TokenZip server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
