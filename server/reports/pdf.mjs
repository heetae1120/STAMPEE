import {renderPaged} from './paged.mjs';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { HttpError } from '../validation.mjs';

// PDF rendering with a local headless Chromium over the DevTools protocol (no paid PDF service).
// - The browser is found from STAMPY_CHROME or common install paths; without one, rendering fails with 503.
// - Each render uses a fresh temporary profile and in-memory HTML, A4 portrait, with a page-number footer.
// - At most PDF_CONCURRENCY renders run at once; each has a hard timeout.
const CANDIDATES = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
export const PDF_CONCURRENCY = 2;
export const PDF_TIMEOUT_MS = 30000;
export const chromePath = () => process.env.STAMPY_CHROME || CANDIDATES.find(p => existsSync(p)) || null;

let running = 0;
const waiting = [];
async function slot() {
  if (running < PDF_CONCURRENCY) { running++; return; }
  await new Promise(resolve => waiting.push(resolve));
  // A queued waiter inherits the released slot.
}
function release() { const next=waiting.shift(); if(next)next(); else running--; }

const unavailable = message => new HttpError(503, 'PDF_UNAVAILABLE', message);

export async function renderPdf(html, { footer = 'STAMPEE', timeoutMs = process.env.STAMPY_PDF_ENGINE==='weasyprint' ? 120000 : PDF_TIMEOUT_MS } = {}) {
  const chrome = chromePath();
  const paged=process.env.STAMPY_PDF_ENGINE==='weasyprint';
  if (!paged&&!chrome) throw unavailable('PDF를 만들 브라우저(Chromium)를 찾지 못했어요. STAMPY_CHROME 경로를 설정해 주세요.');
  await slot();
  let dir;
  let proc, ws, timer;
  try {
    dir = await mkdtemp(join(tmpdir(), 'stampy-pdf-'));
    if(paged)return await renderPaged(html,footer,timeoutMs,dir);
    const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      '--remote-debugging-port=0', '--user-data-dir=' + join(dir, 'profile'), 'about:blank'];

    proc = spawn(chrome, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    const work = (async () => {
      const url = await new Promise((resolve, reject) => {
        let buf = '';
        proc.stderr.on('data', d => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) resolve(m[1]); });
        proc.on('error', reject);
        proc.on('exit', code => reject(unavailable('PDF 브라우저가 시작되지 못했어요. (' + code + ')')));
      });
      ws = new WebSocket(url);
      await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(unavailable('PDF 브라우저에 연결하지 못했어요.')); });
      let seq = 0;
      const pending = new Map();
      ws.onmessage = e => {
        const msg = JSON.parse(e.data);
        if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result); }

      };

      const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
        const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
      const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
      await call('Page.enable', {}, sessionId);
      const {frameTree} = await call('Page.getFrameTree', {}, sessionId);
      await call('Page.setDocumentContent', { frameId:frameTree.frame.id, html }, sessionId);
      const font = await call('Runtime.evaluate', {
        expression: 'document.fonts.load("13px Pretendard").then(fonts=>fonts.length)', awaitPromise:true
      },sessionId);
      if(!font.result.value) throw unavailable('PDF 글꼴을 불러올 수 없어요.');
      const escape = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
      const { data } = await call('Page.printToPDF', {
        paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.55, marginBottom: 0.65, marginLeft: 0.6, marginRight: 0.6,
        printBackground: true, preferCSSPageSize: false, displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: `<div style="width:100%;font-size:8px;color:#6f5e66;padding:0 0.6in;display:flex;justify-content:space-between">
          <span>${escape(footer)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
      }, sessionId);
      await call('Browser.close').catch(() => {});
      return Buffer.from(data, 'base64');
    })();
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(unavailable('PDF 생성 시간이 초과됐어요. 잠시 후 다시 시도해 주세요.')), timeoutMs); });
    const pdf = await Promise.race([work, timeout]);
    if (pdf.subarray(0, 5).toString() !== '%PDF-') throw unavailable('PDF 결과가 올바르지 않아요.');
    return pdf;
  } catch (error) {
    throw error instanceof HttpError ? error : unavailable('PDF를 만들지 못했어요.');
  } finally {
    clearTimeout(timer);
    try { ws?.close(); } catch {}
    if (proc?.pid && proc.exitCode===null && proc.signalCode===null) {
      await new Promise(resolve=>{
        const stop=setTimeout(()=>proc.kill('SIGKILL'),500);
        proc.once('exit',()=>{clearTimeout(stop);resolve()});
        proc.kill('SIGTERM');
      });
    }
    if(dir) await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
    release();
  }
}
