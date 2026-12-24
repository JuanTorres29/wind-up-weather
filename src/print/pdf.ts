import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib';
import { colour, type Sheet, type TextMark, type Tone } from './sheet.ts';

/** Points in a millimetre. */
const K = 72 / 25.4;
const ink = (tone: Tone) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(colour(tone).slice(at, at + 2), 16) / 255) as [number, number, number];
  return rgb(r, g, b);
};

export interface Fonts { regular: ArrayBuffer | Uint8Array; bold: ArrayBuffer | Uint8Array }

/** Draws words that the page's own lettering does not have, such as a name in Arabic or Chinese. */
export type Painter = (mark: TextMark) => Promise<{ png: ArrayBuffer; width: number; height: number; drop: number } | null>;

export async function pdf(sheets: Sheet[], title: string, fonts: Fonts, paint: Painter = async () => null): Promise<Uint8Array> {
  const file = await PDFDocument.create();
  file.registerFontkit(fontkit);
  file.setTitle(title, { showInWindowTitleBar: true });
  file.setCreator('Wind-Up Weather');
  file.setProducer('Wind-Up Weather');
  file.setLanguage('en');
  const regular = await file.embedFont(fonts.regular, { subset: true });
  const bold = await file.embedFont(fonts.bold, { subset: true });
  const known = new Set(regular.getCharacterSet());

  for (const { width, height, marks } of sheets) {
    const page = file.addPage([width * K, height * K]);
    for (const mark of marks) {
      if (mark.kind === 'path') {
        page.drawSvgPath(mark.d, {
          x: 0, y: height * K, scale: K,
          ...(mark.fill && { color: ink(mark.fill) }),
          ...(mark.stroke && { borderColor: ink(mark.stroke), borderWidth: mark.width ?? 0.2 }),
        });
        continue;
      }
      const font: PDFFont = mark.bold ? bold : regular;
      const place = (wide: number) => (mark.x - (mark.anchor === 'end' ? wide : mark.anchor === 'middle' ? wide / 2 : 0)) * K;
      if ([...mark.text].every((letter) => known.has(letter.codePointAt(0)!))) {
        page.drawText(mark.text, {
          x: place(font.widthOfTextAtSize(mark.text, mark.size * K) / K), y: (height - mark.y) * K, size: mark.size * K, font, color: ink(mark.tone),
        });
        continue;
      }
      const picture = await paint(mark);
      if (!picture) continue;
      const image = await file.embedPng(picture.png);
      page.drawImage(image, { x: place(picture.width), y: (height - mark.y - picture.drop) * K, width: picture.width * K, height: picture.height * K });
    }
  }
  return file.save();
}

/** Lets the browser write the words with whatever letters it has, large enough to print well. */
export const paintWords: Painter = async (mark) => {
  const DOTS = 24; // in a millimetre, about 600 to the inch
  const canvas = document.createElement('canvas');
  const face = `${mark.bold ? 700 : 400} ${mark.size * DOTS}px 'National Park', sans-serif`;
  let context = canvas.getContext('2d');
  if (!context) return null;
  context.font = face;
  const wide = Math.ceil(context.measureText(mark.text).width) + 4;
  canvas.width = wide;
  canvas.height = Math.ceil(mark.size * DOTS * 1.7);
  context = canvas.getContext('2d')!;
  context.font = face;
  context.fillStyle = colour(mark.tone);
  context.fillText(mark.text, 2, mark.size * DOTS * 1.2);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  return blob && { png: await blob.arrayBuffer(), width: wide / DOTS, height: canvas.height / DOTS, drop: canvas.height / DOTS - mark.size * 1.2 };
};
