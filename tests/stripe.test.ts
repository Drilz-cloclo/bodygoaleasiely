import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { formEncode, verifyStripeSignature } = await import("@/lib/services/stripe");

const secret = "whsec_test";
const sign = (payload: string, t: number) => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex")}`;

describe("verifyStripeSignature", () => {
  const payload = JSON.stringify({ type: "checkout.session.completed" });
  const now = 1_800_000_000;

  it("accepte une signature valide et récente", () => {
    expect(verifyStripeSignature(payload, sign(payload, now), secret, now)).toBe(true);
  });
  it("refuse une charge modifiée", () => {
    expect(verifyStripeSignature(payload + " ", sign(payload, now), secret, now)).toBe(false);
  });
  it("refuse un mauvais secret, un en-tête absent ou un horodatage trop ancien", () => {
    expect(verifyStripeSignature(payload, sign(payload, now), "autre", now)).toBe(false);
    expect(verifyStripeSignature(payload, null, secret, now)).toBe(false);
    expect(verifyStripeSignature(payload, sign(payload, now - 3600), secret, now)).toBe(false);
  });
});

describe("formEncode", () => {
  it("encode les objets imbriqués au format Stripe", () => {
    expect(formEncode({ a: 1, b: { 0: { price: "p_1" } }, c: undefined, d: "é" })).toEqual(["a=1", "b%5B0%5D%5Bprice%5D=p_1", "d=%C3%A9"]);
  });
});
