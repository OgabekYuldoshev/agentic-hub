import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";

import { chunksOf } from "../src/modules/knowledge/parsing/chunk.ts";
import { parseDocument } from "../src/modules/knowledge/parsing/parse-document.ts";
import { toSearchText } from "../src/modules/knowledge/search-text.ts";
import { makePdf } from "./pdf.ts";

const bytes = (text: string) => new TextEncoder().encode(text);

it("reads a PDF by pages: joins lines, drops running titles, starts a piece at every article", async () => {
  const page = (number: number, lines: string[]) => ["Oila kodeksi", ...lines, "Rasmiy nashr", String(number)];
  const data = makePdf([
    page(1, ["14-modda. Nikoh yoshi", "Nikoh yoshi erkaklar va ayollar uchun o'n", "sakkiz yosh etib belgilanadi."]),
    page(2, ["Uzrli sabablar bo'lsa, yosh ko'pi bilan bir yilga kamay-", "tirilishi mumkin."]),
    page(3, ["15-modda. Nikohga to'sqinlik", "Yaqin qarindoshlar nikohlana olmaydi."]),
    page(4, ["Boshqa hollar qonunda belgilanadi."])
  ]);
  const { chunks, pageCount, unreadPages } = await parseDocument({ data, extension: ".pdf" });
  expect({ pageCount, unreadPages }).toEqual({ pageCount: 4, unreadPages: 0 });
  expect(chunks).toEqual([
    {
      page: 1,
      heading: "14-modda. Nikoh yoshi",
      text: "Nikoh yoshi erkaklar va ayollar uchun o'n sakkiz yosh etib belgilanadi.\nUzrli sabablar bo'lsa, yosh ko'pi bilan bir yilga kamaytirilishi mumkin."
    },
    {
      page: 3,
      heading: "15-modda. Nikohga to'sqinlik",
      text: "Yaqin qarindoshlar nikohlana olmaydi.\nBoshqa hollar qonunda belgilanadi."
    }
  ]);
});

it("tells a scanned PDF from a readable one, and counts scanned pages among others", async () => {
  await expect(parseDocument({ data: makePdf([[], []]), extension: ".pdf" })).rejects.toThrow("skaner");
  const mixed = await parseDocument({ data: makePdf([["Birinchi bet matni."], []]), extension: ".pdf" });
  expect(mixed).toMatchObject({ pageCount: 2, unreadPages: 1, chunks: [{ page: 1 }] });
});

it("reads headings and tables of a Word file", async () => {
  const data = new Uint8Array(await readFile(new URL("./fixtures/fees.docx", import.meta.url)));
  const { chunks } = await parseDocument({ data, extension: ".docx" });
  expect(chunks).toEqual([
    {
      page: null,
      heading: "Davlat boji",
      text: "Boj <b> miqdori & tartibi quyidagicha.\nXizmat | Miqdor\nNikohdan ajratish | 2 baravar"
    },
    { page: null, heading: "5-modda. Imtiyozlar", text: "Nogironlar bojdan ozod etiladi." }
  ]);
});

it("reads text in the old Windows encoding, and refuses files that are not what their name says", async () => {
  // "Закон" in windows-1251
  const data = new Uint8Array([0xc7, 0xe0, 0xea, 0xee, 0xed]);
  expect((await parseDocument({ data, extension: ".txt" })).chunks[0]?.text).toBe("Закон");
  await expect(parseDocument({ data: bytes("x"), extension: ".pdf" })).rejects.toThrow("PDF fayl buzilgan");
  await expect(parseDocument({ data: bytes("x"), extension: ".docx" })).rejects.toThrow("Word fayl buzilgan");
  await expect(parseDocument({ data: new Uint8Array(9), extension: ".txt" })).rejects.toThrow("matn fayli emas");
  await expect(parseDocument({ data: bytes(" \n "), extension: ".md" })).rejects.toThrow("matn yo'q");
});

it("reads an Excel table row by row, with the names of its columns, as people see the cells", async () => {
  const data = new Uint8Array(await readFile(new URL("./fixtures/tariffs.xlsx", import.meta.url)));
  const { chunks } = await parseDocument({ data, extension: ".xlsx" });
  // Without the numbering row, the hidden sheet and the sheet name that says nothing
  expect(chunks).toEqual([
    {
      page: null,
      heading: "Tariflar › Notarial xizmatlar tariflari › I. Shartnomalar, 6–7-qatorlar",
      text: [
        "T/r: 1 | Xizmat: Uy-joy oldi-sotdisi | Boj Foiz: 1.5% | Boj Summa: 1250000 | Amal qiladi: 01.03.2026",
        "T/r: 2 | Xizmat: Ijara | Boj Foiz: 10% | Amal qiladi: 20.05.2026"
      ].join("\n")
    },
    { page: null, heading: "2-qator", text: "Hudud: Toshkent | Telefon: 001 23" }
  ]);
  const wrapped = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]);
  await expect(parseDocument({ data: wrapped, extension: ".xlsx" })).rejects.toThrow("parol");
  await expect(parseDocument({ data: bytes("x"), extension: ".xlsx" })).rejects.toThrow("Excel fayl buzilgan");
});

it("reads a CSV whatever its delimiter, keeps numbers as written, and does not take data for names", async () => {
  const read = async (text: string) => (await parseDocument({ data: bytes(text), extension: ".csv" })).chunks;
  expect(await read('\ufeffXizmat;Kod;Boj\n"Ijara; uy";007;1,5\n\nMeros;008;2')).toEqual([
    {
      page: null,
      heading: "2–4-qatorlar",
      text: "Xizmat: Ijara; uy | Kod: 007 | Boj: 1,5\nXizmat: Meros | Kod: 008 | Boj: 2"
    }
  ]);
  expect((await read("Ijara,10\nMeros,20"))[0]).toMatchObject({
    heading: "1–2-qatorlar",
    text: "Ijara | 10\nMeros | 20"
  });
  await expect(read("\n;;\n")).rejects.toThrow("ma'lumot yo'q");
});

it("repeats the short cells of a long row with every part of its long one", async () => {
  const answer = Array.from({ length: 300 }, (_, index) => `so'z${index}`).join(" ");
  const data = new TextEncoder().encode(`Savol;Javob;Sana\nMuddati qancha?;${answer};15:38:13\n`);
  const { chunks } = await parseDocument({ data, extension: ".csv" });
  expect(chunks.length).toBeGreaterThan(1);
  for (const { text } of chunks) {
    expect(text).toMatch(/^Savol: Muddati qancha\? \| Javob: so'z\d+ .* \| Sana: 15:38:13$/);
    expect(text.length).toBeLessThanOrEqual(1000);
  }
  expect(chunks.map(({ text }) => text.replace(/^.*Javob: | \| Sana.*$/g, "")).join(" ")).toBe(answer);
});

it("cuts long texts into overlapping pieces of a limited size, losing nothing", () => {
  const sentences = Array.from({ length: 120 }, (_, index) => `Bu ${index}-raqamli gap bo'lib, u hujjatda bor.`);
  const block = { page: 1, isHeading: false };
  const chunks = chunksOf([
    { ...block, text: sentences.join(" ") },
    { ...block, page: 2, text: "x".repeat(3000) }
  ]);
  expect(Math.max(...chunks.map(({ text }) => text.length))).toBeLessThanOrEqual(1400);
  for (const sentence of sentences) expect(chunks.some(({ text }) => text.includes(sentence))).toBe(true);
  expect(chunks.map(({ text }) => text.match(/x/g)?.length ?? 0).reduce((a, b) => a + b)).toBeGreaterThanOrEqual(3000);
  const [first, second] = chunks;
  expect(first?.text).toContain(second?.text.slice(0, 60));
});

it("names an article together with its chapter", () => {
  const heading = (text: string) => ({ page: null, isHeading: true, text });
  const text = (value: string) => ({ page: null, isHeading: false, text: value });
  const chunks = chunksOf([heading("1-bob"), heading("1-modda"), text("A."), heading("2-modda"), text("B.")]);
  expect(chunks.map((chunk) => chunk.heading)).toEqual(["1-bob › 1-modda", "2-modda"]);
});

it("takes a lone first line for the title, not for a piece of its own", () => {
  const block = { page: 1, isHeading: false };
  const article = { ...block, isHeading: true, text: "1-modda" };
  expect(chunksOf([{ ...block, text: "Oila kodeksi" }, article, { ...block, text: "A." }])).toEqual([
    { page: 1, heading: "Oila kodeksi › 1-modda", text: "A." }
  ]);
  expect(chunksOf([{ ...block, text: "Kirish so'zi." }, article, { ...block, text: "A." }])).toHaveLength(2);
});

it("writes Uzbek Cyrillic in Latin for the search and leaves Russian alone", () => {
  expect(toSearchText("Ер участкаси учун қандай ҳужжат керак?")).toBe("Yer uchastkasi uchun qanday hujjat kerak?");
  expect(toSearchText("Никоҳ ёши")).toBe("Nikoh yoshi");
  expect(toSearchText("Какие документы нужны для лицензии?")).toBe("Какие документы нужны для лицензии?");
  expect(toSearchText("Oʻzbekiston")).toBe("O'zbekiston");
});
