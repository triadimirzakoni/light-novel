// Pesan error Gemini yang bisa ditindaklanjuti penulis.
import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyAIError, httpErrorMessage, isTransientAIError, streamErrorText } from "@/lib/ai/errors";

const gemini = (status: string, text: string) =>
  new Error(`[GoogleGenerativeAI Error]: Error fetching from https://generativelanguage.googleapis.com/...: [${status}] ${text}`);

test("403 key bocor: pesan langkah ganti key, tidak dicoba ulang", () => {
  const info = classifyAIError(gemini("403 Forbidden", "Your API key was reported as leaked. Please use another API key."));
  assert.equal(info.kind, "KEY");
  assert.equal(info.retry, false);
  assert.match(info.message, /bocor/);
  assert.match(info.message, /Redeploy/);
});

test("429 kuota harian tidak dicoba ulang; 429 sesaat dicoba ulang", () => {
  const daily = classifyAIError(gemini("429 Too Many Requests", "Quota exceeded for metric: generate_content_free_tier_requests, limit: 250, quotaId: GenerateRequestsPerDayPerProjectPerModel"));
  assert.equal(daily.kind, "QUOTA_DAILY");
  assert.equal(daily.retry, false);
  const minute = classifyAIError(gemini("429 Too Many Requests", "Resource has been exhausted (e.g. check quota). quotaId: GenerateRequestsPerMinutePerProjectPerModel"));
  assert.equal(minute.kind, "BUSY");
  assert.equal(isTransientAIError(gemini("503 Service Unavailable", "The model is overloaded.")), true);
});

test("error lore dan error tak dikenal", () => {
  const lore = new Error("Database cerita tidak bisa dibaca.");
  lore.name = "LoreUnavailableError";
  assert.deepEqual(classifyAIError(lore), { kind: "LORE", message: "Database cerita tidak bisa dibaca.", retry: false });
  assert.equal(classifyAIError(new Error("sesuatu yang aneh")).kind, "OTHER");
  assert.equal(classifyAIError(gemini("400 Bad Request", "API key not valid. Please pass a valid API key.")).kind, "KEY");
});

test("pesan HTTP di browser dan isi penanda ERROR di stream", () => {
  assert.match(httpErrorMessage(504, "Review AI"), /batas waktu/);
  assert.equal(streamErrorText("prosa...\n\n[ERROR: Gemini sedang penuh.]"), "Gemini sedang penuh.");
  assert.equal(streamErrorText("prosa biasa"), null);
});
