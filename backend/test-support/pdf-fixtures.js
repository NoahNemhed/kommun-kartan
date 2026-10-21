import { PDFDocument, StandardFonts } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';

export async function textPdf(text = 'Municipal planning document for public services. Synthetic text fixture without relevant keywords.') {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage([800, 400]);
  text.split('\n').forEach((line, index) => page.drawText(line, { x: 40, y: 340 - index * 45, size: 22, font }));
  return Buffer.from(await document.save());
}

export async function scannedPdf() {
  const canvas = createCanvas(1600, 700);
  const context = canvas.getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'black';
  context.font = '48px Arial';
  ['Kommunal AI policy', 'Artificiell intelligens i kommunen', 'ChatGPT och Copilot i verksamheten'].forEach((line, index) => context.fillText(line, 80, 150 + index * 120));
  const document = await PDFDocument.create();
  const image = await document.embedPng(canvas.toBuffer('image/png'));
  document.addPage([800, 350]).drawImage(image, { x: 0, y: 0, width: 800, height: 350 });
  return Buffer.from(await document.save());
}
