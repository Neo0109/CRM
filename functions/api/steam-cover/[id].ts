import type { PagesContext } from "../../_lib/crm";

// 看板封面兜底：查 Steam appdetails 拿真实 header_image 再 302 跳转。只接受纯数字 app id，只跳转到 Steam CDN。
const steamCdn = /^https:\/\/(shared|cdn)\.(akamai|cloudflare|fastly)\.steamstatic\.com\//;

export const onRequestGet = async ({ params }: PagesContext) => {
  const id = String(params.id ?? "");
  if (!/^\d{1,10}$/.test(id)) return new Response("bad app id", { status: 400 });
  try {
    const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=basic`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; crm-cover/1.0)" },
      cf: { cacheTtl: 86400, cacheEverything: true }
    } as RequestInit);
    const body = await res.json() as Record<string, { success?: boolean; data?: { header_image?: string } }>;
    const image = body?.[id]?.data?.header_image;
    if (typeof image === "string" && steamCdn.test(image)) {
      return new Response(null, { status: 302, headers: { Location: image, "Cache-Control": "public, max-age=86400" } });
    }
  } catch {
    // 落到 404，由卡片显示首字母占位
  }
  return new Response("cover not found", { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });
};
