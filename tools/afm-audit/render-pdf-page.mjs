#!/usr/bin/env node

/** Render one local AFM PDF page to PNG without opening a desktop/browser window. */
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const dependencyRoot = path.resolve('.tmp/afm-render/node_modules');
const canvasPath = path.join(dependencyRoot, '@napi-rs/canvas/index.js');
const pdfjsPath = path.join(dependencyRoot, 'pdfjs-dist/legacy/build/pdf.mjs');
const canvasModule = pathToFileURL(canvasPath).href;
const pdfjsModule = pathToFileURL(pdfjsPath).href;

if (!fs.existsSync(canvasPath) || !fs.existsSync(pdfjsPath)) {
  console.error('Renderer dependencies are missing. Install them under .tmp with:');
  console.error('npm.cmd install --prefix .tmp/afm-render --no-save --no-audit --no-fund pdfjs-dist@6.5.438 @napi-rs/canvas@1.2.1');
  process.exit(2);
}

const { createCanvas, DOMMatrix, ImageData, Path2D } = await import(canvasModule);
globalThis.DOMMatrix ??= DOMMatrix;
globalThis.ImageData ??= ImageData;
globalThis.Path2D ??= Path2D;
const { getDocument } = await import(pdfjsModule);

const [pdfPath, pageArg, outputPath, dpiArg = '300'] = process.argv.slice(2);
const pageNumber = Number(pageArg);
const dpi = Number(dpiArg);
if (!pdfPath || !Number.isInteger(pageNumber) || pageNumber < 1 || !outputPath || !Number.isFinite(dpi) || dpi < 72) {
  console.error('Usage: node tools/afm-audit/render-pdf-page.mjs <pdf> <1-based-page> <output.png> [dpi>=72]');
  process.exit(2);
}

const input = path.resolve(pdfPath);
const output = path.resolve(outputPath);
if (!fs.existsSync(input)) {
  console.error(`PDF not found: ${input}`);
  process.exit(2);
}

const assetRoot = path.resolve(dependencyRoot, 'pdfjs-dist');
const assetServer = createServer((request, response) => {
  const relativePath = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname).replace(/^\/+/, '');
  const assetPath = path.resolve(assetRoot, relativePath);
  if (!assetPath.startsWith(`${assetRoot}${path.sep}`)) {
    response.writeHead(403).end();
    return;
  }
  const contentType = assetPath.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
  response.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(assetPath).on('error', () => response.destroy()).pipe(response);
});

await new Promise((resolve) => assetServer.listen(0, '127.0.0.1', resolve));
const assetUrl = `http://127.0.0.1:${assetServer.address().port}/`;
try {
  const loadingTask = getDocument({
    data: new Uint8Array(fs.readFileSync(input)),
    useSystemFonts: true,
    useWorkerFetch: true,
    wasmUrl: `${assetUrl}wasm/`,
    cMapUrl: `${assetUrl}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${assetUrl}standard_fonts/`,
  });
  const pdf = await loadingTask.promise;
  if (pageNumber > pdf.numPages) throw new RangeError(`PDF has ${pdf.numPages} pages; requested ${pageNumber}`);
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: dpi / 72 });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, canvas.toBuffer('image/png'));
  console.log(JSON.stringify({ pdf: input, pages: pdf.numPages, page: pageNumber, dpi, pixels: [canvas.width, canvas.height], output }));
  await loadingTask.destroy();
} finally {
  assetServer.close();
}
