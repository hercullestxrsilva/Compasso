import { afterEach, describe, expect, it, vi } from 'vitest';
import { PdfRenderer, pdfResources, renderPdfPage } from '../src/pdf/render';

const mocks = vi.hoisted(() => ({ getDocument: vi.fn() }));
vi.mock('pdfjs-dist', () => ({
  getDocument: mocks.getDocument,
  version: 'test-version',
  GlobalWorkerOptions: {},
}));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/worker.mjs' }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => {
    resolve = r;
  });
  return { promise, resolve };
}
function setup() {
  const drawImage = vi.fn();
  const canvas = { width: 11, height: 12, getContext: () => ({ drawImage }) } as unknown as HTMLCanvasElement;
  const buffer = { width: 0, height: 0 };
  vi.stubGlobal('window', { document: { createElement: () => buffer } });
  vi.stubGlobal('location', { href: 'http://localhost:4188/' });
  vi.stubGlobal('devicePixelRatio', 2);
  const rendering = deferred<void>();
  const page = {
    getViewport: ({ scale }: { scale: number }) => ({ width: 500 * scale, height: 650 * scale }),
    render: vi.fn(() => ({ promise: rendering.promise, cancel: vi.fn() })),
    cleanup: vi.fn(() => true),
  };
  const getPage = vi.fn(async () => page);
  const destroy = vi.fn(async () => {});
  mocks.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 2, getPage }), destroy });
  const controller = new AbortController();
  const run = () =>
    renderPdfPage({
      blob: new Blob(['pdf']),
      canvas,
      page: 1,
      width: 600,
      zoom: 1,
      signal: controller.signal,
    });
  return { canvas, drawImage, page, getPage, destroy, controller, rendering, run };
}

describe('PDF rendering', () => {
  it('uses matching, same-origin decoder/font resources and reports malformed images', () => {
    const resources = pdfResources('5.4.624', 'https://compasso.example/');
    expect(resources.wasmUrl).toBe('https://compasso.example/pdfjs/5.4.624/wasm/');
    expect(resources.cMapUrl).toContain('/5.4.624/cmaps/');
    expect(resources.standardFontDataUrl).toContain('/5.4.624/standard_fonts/');
    expect(resources.iccUrl).toContain('/5.4.624/iccs/');
    expect(resources.stopAtErrors).toBe(true);
    // Published in a folder of a site.
    expect(pdfResources('5.4.624', 'https://exemplo.example/Compasso/').wasmUrl).toBe(
      'https://exemplo.example/Compasso/pdfjs/5.4.624/wasm/',
    );
  });
  it('does not erase the visible page until the replacement has finished', async () => {
    const s = setup();
    const result = s.run();
    await vi.waitFor(() => expect(s.page.render).toHaveBeenCalled());
    expect(s.canvas.width).toBe(11);
    expect(s.drawImage).not.toHaveBeenCalled();
    s.rendering.resolve();
    expect(await result).toEqual({ pages: 2, ratio: 1.3 });
    expect(s.drawImage).toHaveBeenCalledOnce();
    expect(s.canvas.width).toBe(960);
    expect(s.page.cleanup).toHaveBeenCalledOnce();
    expect(s.destroy).toHaveBeenCalledOnce();
  });
  it('never publishes an obsolete render after zoom or page navigation', async () => {
    const s = setup();
    const result = s.run();
    const rejected = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(s.page.render).toHaveBeenCalled());
    s.controller.abort();
    s.rendering.resolve();
    await rejected;
    expect(s.drawImage).not.toHaveBeenCalled();
    expect(s.canvas.width).toBe(11);
    expect(s.destroy).toHaveBeenCalledOnce();
  });
  it('does not start rendering when canceled while a page is loading', async () => {
    const s = setup();
    const pending = deferred<typeof s.page>();
    s.getPage.mockReturnValue(pending.promise);
    const result = s.run();
    const rejected = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(s.getPage).toHaveBeenCalled());
    s.controller.abort();
    pending.resolve(s.page);
    await rejected;
    expect(s.page.render).not.toHaveBeenCalled();
    expect(s.drawImage).not.toHaveBeenCalled();
  });
});

function sharedSetup() {
  const drawImage = vi.fn();
  const canvas = { width: 1, height: 1, getContext: () => ({ drawImage }) } as unknown as HTMLCanvasElement;
  vi.stubGlobal('window', { document: { createElement: () => ({ width: 0, height: 0 }) } });
  vi.stubGlobal('location', { href: 'http://localhost:4188/' });
  vi.stubGlobal('devicePixelRatio', 1);
  const renders: { page: number; scale: number; finish: () => void; cancel: ReturnType<typeof vi.fn> }[] = [];
  let autoFinish = true;
  // PDF.js returns the same proxy for a page number every time.
  const proxies = new Map<number, { cleanup: ReturnType<typeof vi.fn> }>();
  const getPage = vi.fn(async (page: number) => {
    const proxy = proxies.get(page) ?? {
      getViewport: ({ scale }: { scale: number }) => ({ width: 500 * scale, height: 650 * scale }),
      render: vi.fn(({ viewport }: { viewport: { width: number } }) => {
        const done = deferred<void>();
        const cancel = vi.fn();
        renders.push({ page, scale: viewport.width / 500, finish: () => done.resolve(), cancel });
        if (autoFinish) done.resolve();
        return { promise: done.promise, cancel };
      }),
      cleanup: vi.fn(() => true),
    };
    proxies.set(page, proxy);
    return proxy;
  });
  const destroy = vi.fn(async () => {});
  mocks.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 3, getPage }), destroy });
  return {
    canvas,
    drawImage,
    destroy,
    renders,
    cleanups: (page: number) => proxies.get(page)?.cleanup.mock.calls.length ?? 0,
    manual: () => (autoFinish = false),
    renderer: new PdfRenderer(new Blob(['pdf'])),
  };
}

describe('PDF renderer reuse', () => {
  it('parses the document once for pages, zoom and resize', async () => {
    const s = sharedSetup();
    const signal = new AbortController().signal;
    await s.renderer.render({ canvas: s.canvas, page: 1, width: 600, zoom: 1, signal });
    await s.renderer.render({ canvas: s.canvas, page: 2, width: 600, zoom: 1, signal });
    await s.renderer.render({ canvas: s.canvas, page: 2, width: 600, zoom: 1.5, signal });
    expect(await s.renderer.render({ canvas: s.canvas, page: 3, width: 800, zoom: 1, signal })).toEqual({
      pages: 3,
      ratio: 1.3,
    });
    expect(mocks.getDocument).toHaveBeenCalledOnce();
    expect(s.drawImage).toHaveBeenCalledTimes(4);
    expect(s.destroy).not.toHaveBeenCalled();
    s.renderer.destroy();
    s.renderer.destroy();
    expect(s.destroy).toHaveBeenCalledOnce();
  });

  it('keeps the shared document open when a render is canceled', async () => {
    const s = sharedSetup();
    s.manual();
    const controller = new AbortController();
    const result = s.renderer.render({
      canvas: s.canvas,
      page: 1,
      width: 600,
      zoom: 1,
      signal: controller.signal,
    });
    const rejected = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(s.renders).toHaveLength(1));
    controller.abort();
    expect(s.renders[0].cancel).toHaveBeenCalledOnce();
    s.renders[0].finish();
    await rejected;
    expect(s.drawImage).not.toHaveBeenCalled();
    expect(s.destroy).not.toHaveBeenCalled();
  });

  it('shows a pre-rendered next page without rendering it again', async () => {
    const s = sharedSetup();
    const signal = new AbortController().signal;
    await s.renderer.render({ canvas: s.canvas, page: 1, width: 600, zoom: 1, signal });
    s.renderer.prefetch({ page: 2, width: 600, zoom: 1 });
    await vi.waitFor(() => expect(s.renders).toHaveLength(2));
    await s.renderer.render({ canvas: s.canvas, page: 2, width: 600, zoom: 1, signal });
    expect(s.renders.map(r => r.page)).toEqual([1, 2]);
    expect(s.drawImage).toHaveBeenCalledTimes(2);
  });

  it('drops a pre-rendered page when the size changes', async () => {
    const s = sharedSetup();
    s.manual();
    const signal = new AbortController().signal;
    s.renderer.prefetch({ page: 2, width: 600, zoom: 1 });
    await vi.waitFor(() => expect(s.renders).toHaveLength(1));
    const next = s.renderer.render({ canvas: s.canvas, page: 2, width: 600, zoom: 2, signal });
    expect(s.renders[0].cancel).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(s.renders).toHaveLength(2));
    s.renders[1].finish();
    await next;
    expect(s.renders[1].scale).toBeCloseTo(2.4);
  });

  it('releases the decoded images of each page once it is drawn', async () => {
    const s = sharedSetup();
    s.manual();
    const signal = new AbortController().signal;
    const first = s.renderer.render({ canvas: s.canvas, page: 1, width: 600, zoom: 1, signal });
    await vi.waitFor(() => expect(s.renders).toHaveLength(1));
    expect(s.cleanups(1)).toBe(0);
    s.renders[0].finish();
    await first;
    expect(s.cleanups(1)).toBe(1);

    s.renderer.prefetch({ page: 2, width: 600, zoom: 1 });
    await vi.waitFor(() => expect(s.renders).toHaveLength(2));
    s.renders[1].finish();
    await vi.waitFor(() => expect(s.cleanups(2)).toBe(1));

    // A canceled render releases its page as well.
    const controller = new AbortController();
    const third = s.renderer.render({
      canvas: s.canvas,
      page: 3,
      width: 600,
      zoom: 1,
      signal: controller.signal,
    });
    const rejected = expect(third).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(s.renders).toHaveLength(3));
    controller.abort();
    s.renders[2].finish();
    await rejected;
    expect(s.cleanups(3)).toBe(1);
  });

  it('does not pre-render past the last page', async () => {
    const s = sharedSetup();
    const signal = new AbortController().signal;
    s.renderer.prefetch({ page: 4, width: 600, zoom: 1 });
    await s.renderer.render({ canvas: s.canvas, page: 3, width: 600, zoom: 1, signal });
    expect(s.renders.map(r => r.page)).toEqual([3]);
  });
});
