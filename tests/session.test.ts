// Test sesi login dengan nilai uji (bukan rahasia asli).
process.env.AUTH_SECRET = "nilai-uji-bukan-rahasia-123";
process.env.APP_PASSWORD = "password-uji";
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPassword, createSessionToken, verifySessionToken } from "@/lib/auth/session";

test("token sesi yang dibuat server diterima", async () => {
  assert.equal(await verifySessionToken(await createSessionToken()), true);
});

test("token rusak, palsu, atau kedaluwarsa ditolak", async () => {
  const token = await createSessionToken();
  const [exp, sig] = token.split(".");
  assert.equal(await verifySessionToken(`${exp}.${sig.replace(/.$/, sig.endsWith("0") ? "1" : "0")}`), false);
  assert.equal(await verifySessionToken(`${Number(exp) + 10}.${sig}`), false);
  assert.equal(await verifySessionToken(`1.${sig}`), false);
  assert.equal(await verifySessionToken(undefined), false);
  assert.equal(await verifySessionToken("sampah"), false);
});

test("password dicek dengan benar", async () => {
  assert.equal(await checkPassword("password-uji"), true);
  assert.equal(await checkPassword("salah"), false);
});
