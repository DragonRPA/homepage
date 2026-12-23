"use client";

import {
  HR_REGULATION_PRINT_CSS,
  buildPrintDocument,
} from "./hrRegulationDomain";

/**
 * 규정 PDF 내려받기·출력 (브라우저 렌더링 기반)
 * - HTML 블록을 A4 쪽 단위로 묶어 html2canvas로 이미지화한 뒤 jsPDF에 쪽별로 삽입한다.
 * - 한글 폰트는 브라우저 시스템 폰트를 사용하므로 별도 폰트 파일이 필요 없다.
 */

export interface HrPdfOptions {
  fileName: string;
  headerHtml: string;
  blocks: string[];
  footerText: string;
  landscape?: boolean;
  repeatHeader?: boolean;
  onProgress?: (done: number, total: number) => void;
}

const PAGE_MARGIN = 36;
const FOOTER_H = 22;

function nextFrame(): Promise<void> {
  return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
}

export async function downloadRegulationPdf(opts: HrPdfOptions): Promise<void> {
  const landscape = Boolean(opts.landscape);
  const pageW = landscape ? 1123 : 794;
  const pageH = landscape ? 794 : 1123;
  const contentW = pageW - PAGE_MARGIN * 2;

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  const stage = document.createElement("div");
  stage.style.cssText = `position:fixed;left:-20000px;top:0;width:${pageW}px;background:#fff;z-index:-1`;
  const style = document.createElement("style");
  style.textContent = HR_REGULATION_PRINT_CSS;
  stage.appendChild(style);
  document.body.appendChild(stage);

  try {
    const measure = document.createElement("div");
    measure.className = "rg-root";
    measure.style.width = `${contentW}px`;
    stage.appendChild(measure);

    const headerEl = document.createElement("div");
    headerEl.innerHTML = opts.headerHtml;
    measure.appendChild(headerEl);
    await nextFrame();
    const headerH = headerEl.getBoundingClientRect().height;

    const blockEls: HTMLElement[] = [];
    for (const html of opts.blocks) {
      const el = document.createElement("div");
      el.innerHTML = html;
      measure.appendChild(el);
      blockEls.push(el);
    }
    await nextFrame();
    const heights = blockEls.map((el) => el.getBoundingClientRect().height + 2);

    const bodyH = pageH - PAGE_MARGIN * 2 - FOOTER_H;
    const pages: number[][] = [];
    let cur: number[] = [];
    let used = 0;
    heights.forEach((h, i) => {
      const headRoom = pages.length === 0 || opts.repeatHeader ? headerH : 0;
      const limit = bodyH - headRoom;
      if (cur.length > 0 && used + h > limit) {
        pages.push(cur);
        cur = [];
        used = 0;
      }
      cur.push(i);
      used += h;
    });
    if (cur.length > 0) pages.push(cur);
    if (pages.length === 0) pages.push([]);

    const pdf = new jsPDF({
      orientation: landscape ? "landscape" : "portrait",
      unit: "mm",
      format: "a4",
    });
    const mmW = landscape ? 297 : 210;
    const mmH = landscape ? 210 : 297;

    for (let p = 0; p < pages.length; p++) {
      const page = document.createElement("div");
      page.className = "rg-root";
      page.style.cssText = `width:${pageW}px;height:${pageH}px;padding:${PAGE_MARGIN}px;position:relative;overflow:hidden;background:#fff`;
      const showHeader = p === 0 || opts.repeatHeader;
      page.innerHTML = `${showHeader ? opts.headerHtml : ""}${pages[p]
        .map((i) => opts.blocks[i])
        .join("")}<div class="rg-foot" style="position:absolute;left:${PAGE_MARGIN}px;right:${PAGE_MARGIN}px;bottom:${PAGE_MARGIN - 10}px">${opts.footerText} · ${p + 1} / ${pages.length}</div>`;
      stage.appendChild(page);
      await nextFrame();
      const canvas = await html2canvas(page, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        logging: false,
      });
      if (p > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, mmW, mmH);
      stage.removeChild(page);
      opts.onProgress?.(p + 1, pages.length);
    }

    const safeName = opts.fileName.replace(/[\\/:*?"<>|]/g, "_");
    pdf.save(safeName.endsWith(".pdf") ? safeName : `${safeName}.pdf`);
  } finally {
    document.body.removeChild(stage);
  }
}

export function printRegulationHtml(
  title: string,
  headerHtml: string,
  blocks: string[],
  landscape: boolean
): boolean {
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.open();
  win.document.write(buildPrintDocument(title, headerHtml, blocks, landscape));
  win.document.close();
  return true;
}
