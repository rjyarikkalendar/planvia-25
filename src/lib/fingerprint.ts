// Lightweight browser fingerprint for anonymous plan-creation limits.
// Not for security/auth — only for soft rate-limiting on the server.

let _cached: string | null = null;

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function canvasSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 60;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "no-canvas";
    ctx.textBaseline = "top";
    ctx.font = "16px 'Arial'";
    ctx.fillStyle = "#f60";
    ctx.fillRect(0, 0, 240, 60);
    ctx.fillStyle = "#069";
    ctx.fillText("planvia-fp ☂️", 4, 4);
    return canvas.toDataURL().slice(-128);
  } catch {
    return "canvas-fail";
  }
}

export async function getBrowserFingerprint(): Promise<string> {
  if (_cached) return _cached;
  try {
    const stored = localStorage.getItem("pv_fp");
    if (stored && stored.length === 64) {
      _cached = stored;
      return stored;
    }
  } catch { /* ignore */ }

  const parts = [
    navigator.userAgent,
    navigator.language,
    String(navigator.hardwareConcurrency || ""),
    String((navigator as any).deviceMemory || ""),
    String(screen.width) + "x" + String(screen.height) + "x" + String(screen.colorDepth),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    canvasSignature(),
  ];
  const hash = await sha256Hex(parts.join("||"));
  _cached = hash;
  try { localStorage.setItem("pv_fp", hash); } catch { /* ignore */ }
  return hash;
}
