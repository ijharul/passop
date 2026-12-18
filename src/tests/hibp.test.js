import { describe, expect, it, vi } from "vitest";
import { checkPasswordBreach, parseHibpRangeResponse, sha1Hex } from "../utils/hibp";

// SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
const PASSWORD_PREFIX = "5BAA6";
const PASSWORD_SUFFIX = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";

describe("HIBP k-Anonymity Client", () => {
  describe("sha1Hex", () => {
    it("computes exact uppercase 40-char SHA-1 digests", async () => {
      expect(await sha1Hex("password")).toBe(`${PASSWORD_PREFIX}${PASSWORD_SUFFIX}`);
      expect(await sha1Hex("")).toBe("DA39A3EE5E6B4B0D3255BFEF95601890AFD80709");
    });
  });

  describe("parseHibpRangeResponse", () => {
    it("parses exact breach count and ignores :0 padded lines", () => {
      const rangeText = [
        "003D68EB55068C33ACE09247EE4C639306B:3",
        `${PASSWORD_SUFFIX}:9545824`,
        "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:0",
      ].join("\r\n");

      expect(parseHibpRangeResponse(rangeText, PASSWORD_SUFFIX)).toBe(9545824);
      expect(parseHibpRangeResponse(rangeText, PASSWORD_SUFFIX.toLowerCase())).toBe(9545824);
      expect(parseHibpRangeResponse(rangeText, "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF")).toBe(0);
      expect(parseHibpRangeResponse(rangeText, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")).toBe(0);
    });
  });

  describe("checkPasswordBreach", () => {
    it("transmits only the 5-char prefix with Add-Padding: true and detects breached password", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () =>
          `0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${PASSWORD_SUFFIX}:3861493\r\n`,
      });

      const result = await checkPasswordBreach("password", { fetchImpl: fetchMock });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [calledUrl, calledOpts] = fetchMock.mock.calls[0];
      expect(calledUrl).toBe(`https://api.pwnedpasswords.com/range/${PASSWORD_PREFIX}`);
      expect(new URL(calledUrl).pathname).toBe(`/range/${PASSWORD_PREFIX}`);
      expect(calledUrl).not.toContain(PASSWORD_SUFFIX);
      expect(new URL(calledUrl).pathname).not.toContain("password");
      expect(calledOpts.headers["Add-Padding"]).toBe("true");
      expect(result).toEqual({ breached: true, count: 3861493 });
    });

    it("returns safe (count 0) when suffix is padded with :0 or absent", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => `${PASSWORD_SUFFIX}:0\r\n003D68EB55068C33ACE09247EE4C639306B:2\r\n`,
      });

      const result = await checkPasswordBreach("password", { fetchImpl: fetchMock });
      expect(result).toEqual({ breached: false, count: 0 });
    });

    it("throws error on upstream non-200 status instead of returning false-safe result", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => "Service Unavailable",
      });

      await expect(checkPasswordBreach("password", { fetchImpl: fetchMock })).rejects.toThrow(
        "Unable to verify breach status right now",
      );
    });

    it("throws error on network failure when no proxy fallback is provided", async () => {
      const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

      await expect(checkPasswordBreach("password", { fetchImpl: fetchMock })).rejects.toThrow(
        "Unable to verify breach status right now",
      );
    });

    it("falls back to proxyFetcher with only the 5-char prefix when direct fetch fails", async () => {
      const fetchMock = vi.fn().mockRejectedValue(new Error("CORS blocked"));
      const proxyMock = vi.fn().mockResolvedValue(`${PASSWORD_SUFFIX}:42\n`);

      const result = await checkPasswordBreach("password", {
        fetchImpl: fetchMock,
        proxyFetcher: proxyMock,
      });

      expect(proxyMock).toHaveBeenCalledTimes(1);
      expect(proxyMock).toHaveBeenCalledWith(PASSWORD_PREFIX);
      expect(result).toEqual({ breached: true, count: 42 });
    });

    it("also falls back to proxyFetcher returning { rangeText } on non-200 direct response", async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 429 });
      const proxyMock = vi.fn().mockResolvedValue({ rangeText: `${PASSWORD_SUFFIX}:0\n` });

      const result = await checkPasswordBreach("password", {
        fetchImpl: fetchMock,
        proxyFetcher: proxyMock,
      });

      expect(proxyMock).toHaveBeenCalledWith(PASSWORD_PREFIX);
      expect(result).toEqual({ breached: false, count: 0 });
    });

    it("throws when both direct fetch and proxyFetcher fail", async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
      const proxyMock = vi.fn().mockRejectedValue(new Error("Proxy offline"));

      await expect(
        checkPasswordBreach("password", { fetchImpl: fetchMock, proxyFetcher: proxyMock }),
      ).rejects.toThrow("Unable to verify breach status right now");
    });
  });
});
