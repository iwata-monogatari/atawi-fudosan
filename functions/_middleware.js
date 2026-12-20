import {withNetwork} from '../shared/site-network/network-directory.mjs';
async function fetchFooter(context) {
  const path = new URL(context.request.url).pathname;
  const compact = ["/", "/karte/", "/karte/sample/", "/karte/line/", "/results/", "/faq/", "/privacy/", "/karte/results/iwata-farmland-202609/", "/karte/results/iwata-house-202510/"].includes(path);
  const response = await context.env.ASSETS.fetch(
    new URL(compact ? "/partials/consultation-footer.html" : "/partials/footer.html", context.request.url)
  );

  if (!response.ok) return null;
  const footer = await response.text();
  // Keep a partially completed form (and the current query) in the same document.
  // Other services keep their own entry points.
  if (path === "/karte/" || path === "/karte/sample/") {
    const entry = path === "/karte/" ? '#unifiedApply' : '/karte/#unifiedApply';
    return footer.replace('href="/karte/"', 'href="' + entry + '" data-stage="cta_click"');
  }
  return footer;
}

function isReadRequest(request) {
  return request.method === "GET" || request.method === "HEAD";
}

// amp 系キーを url から取り除く。取り除いたら true。
function stripAmpParams(url) {
  let changed = false;
  for (const key of [...new Set(url.searchParams.keys())]) {
    if (key === "amp" || key.startsWith("amp;") || key === "amp&amp") {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  return changed;
}

// 更新済みHTMLから古いキャッシュの共通ヘッダーCSSを参照しない。
export function headerStylesheetHref(href) {
  if (!/^\/assets\/site-header\.css(?:[?#]|$)/.test(href || "")) return href;
  const url = new URL(href, "https://fudosan.atawi.link/");
  url.searchParams.set("v", "20261030-text200");
  return url.pathname + url.search + url.hash;
}

async function onRequestOriginal(context) {
  const url = new URL(context.request.url);

  // The administration shell uses no analytics or injected public footer.
  // All private records are returned only by the authenticated admin API.
  if (url.pathname.startsWith('/admin/') || url.pathname.startsWith('/api/admin/')) {
    const result = await context.next();
    const response = new Response(result.body, result);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    return response;
  }

  // 旧見本PDFには価格目安がなく実費請求の記載も残るため、新しい詳細見本へ案内する。
  if (
    url.pathname === "/karte/sample/pdf/fujigaoka-jikka-karte-sample-a.pdf" ||
    url.pathname === "/karte/sample/pdf/fujigaoka-jikka-karte-sample-b.pdf"
  ) {
    return Response.redirect(new URL("/karte/sample/pdf/fujigaoka-jikka-karte-detail-sample.pdf", url).toString(), 301);
  }

  // 旧AMP由来の「?amp=&amp=」付きURLが索引されている。_redirects はクエリ文字列を
  // 照合できない(Cloudflare Pages の仕様)ため、ここでクエリを落とした正規URLへ301する。
  // 「amp」「amp;amp」(&amp; がそのまま入ったもの)のキーだけを対象にし、他のクエリは維持する。
  if (isReadRequest(context.request) && stripAmpParams(url)) {
    return Response.redirect(url.toString(), 301);
  }

  if (url.searchParams.has("fga_internal")) {
    url.searchParams.delete("fga_internal");
    return Response.redirect(url.toString(), 301);
  }

  if (url.pathname.startsWith("/partials/")) {
    return context.next();
  }

  const response = await context.next();
  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("text/html")) {
    return response;
  }

  const footerHtml = await fetchFooter(context);
  if (!footerHtml) return response;

  return new HTMLRewriter()
    .on('link[rel="stylesheet"]', {
      element(element) {
        const href = element.getAttribute("href");
        const updated = headerStylesheetHref(href);
        if (updated !== href) element.setAttribute("href", updated);
      },
    })
    // Company details are included once in the replacement footer.
    .on(".fgo-company-info", {
      element(element) {
        element.remove();
      },
    })
    .on("footer", {
      element(element) {
        element.remove();
      },
    })
    .on("body", {
      element(element) {
        element.append(
          `<footer class="fgo-global-footer-shell">${footerHtml}</footer>`,
          { html: true }
        );
      },
    })
    .transform(response);
}

export async function onRequest(context) {
  return withNetwork(context, () => onRequestOriginal(context));
}
