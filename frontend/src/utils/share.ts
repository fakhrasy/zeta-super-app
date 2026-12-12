/** Berbagi tautan produk: salin ke clipboard dulu, Web Share sebagai cadangan.
 * Hasilnya jujur — 'copied' hanya bila writeText benar-benar berhasil,
 * 'shared' bila lembar berbagi dituntaskan, 'cancelled' bila pengguna
 * menutup lembar berbagi sendiri (bukan kegagalan). Melempar Error bila
 * tidak ada mekanisme berbagi yang tersedia atau semuanya gagal. */
export type ShareLinkResult = "copied" | "shared" | "cancelled";

export async function shareProductLink(
  url: string,
  title: string,
): Promise<ShareLinkResult> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard?.writeText
  ) {
    try {
      await navigator.clipboard.writeText(url);
      return "copied";
    } catch {
      // Clipboard gagal (mis. izin ditolak) — coba Web Share di bawah.
    }
  }
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function"
  ) {
    try {
      await navigator.share({ title, text: title, url });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError")
        return "cancelled";
      throw new Error("Berbagi gagal.");
    }
  }
  throw new Error("Peramban ini tidak mendukung salin tautan.");
}
