import type { ReactNode } from "react";
import { AI_PROMPT_MAX, AI_TRY_HISTORY_MAX, INTEGRATION_KEYS_MAX, PUBLIC_API_ERRORS } from "@agentic-hub/contracts";
import { Alert, Anchor, Box, Container, Grid, Group, NavLink, Paper, Stack } from "@mantine/core";
import { WarningIcon } from "@phosphor-icons/react";

import { useDocumentTitle } from "@/shared/lib";
import { ColorSchemeToggle } from "@/shared/ui/color-scheme-toggle";
import { Logo } from "@/shared/ui/logo";
import { Markdown } from "@/shared/ui/markdown";
import { PageHeader } from "@/shared/ui/page-header";
import { SectionCard } from "@/shared/ui/section-layout";

import {
  ANSWER_EXAMPLE,
  askSamples,
  curlAgents,
  ERROR_EXAMPLE,
  STREAM_EXAMPLE,
  streamSamples,
  USER_EXAMPLE
} from "../config/samples.ts";
import classes from "./api-docs-page.module.scss";
import { CodeBlock } from "./code-block.tsx";
import { type Field, FieldsTable } from "./fields-table.tsx";

const API = `${window.location.origin}/api/v1`;

const REQUEST_FIELDS: Field[] = [
  { name: "question", type: "matn, majburiy", text: `Foydalanuvchi savoli, ko'pi bilan ${AI_PROMPT_MAX} ta belgi` },
  {
    name: "history",
    type: "ro'yxat",
    text: `Suhbatning oldingi savol-javoblari, eskisidan yangisiga: \`{ question, answer }\`. Ko'pi bilan ${AI_TRY_HISTORY_MAX} ta, uzunrog'ida oxirgilarini yuboring`
  },
  { name: "stream", type: "ha / yo'q", text: "`true` bo'lsa, javob yozilishi bilan bo'lib-bo'lib keladi" },
  { name: "user", type: "obyekt", text: "Savol kim nomidan: `{ id }`. Pastdagi [Foydalanuvchi nomidan](#user) bo'limi" }
];

const ANSWER_FIELDS: Field[] = [
  {
    name: "requestId",
    type: "UUID",
    text: "So'rov raqami, `X-Request-Id` sarlavhasida ham bor. Muammo haqida yozganda shuni ayting"
  },
  {
    name: "answer",
    type: "matn",
    text: "Markdown ko'rinishidagi javob. HTML qilib chiqarishda xavfsiz kutubxonadan foydalaning"
  },
  { name: "truncated", type: "ha / yo'q", text: "Javob agentning uzunlik chegarasida kesilgan" },
  {
    name: "sources",
    type: "ro'yxat",
    text: "Agent tayangan hujjat parchalari. Javobdagi `[1]` shu yerdagi `number: 1`"
  },
  {
    name: "tools",
    type: "ro'yxat",
    text: "Agent murojaat qilgan tizimlar va natijasi. `ok: false`: tizim javob bermagan"
  },
  { name: "usage", type: "obyekt", text: "Sarflangan tokenlar. Model aytmasa, `null`" }
];

const EVENTS: Field[] = [
  { name: "sources", type: "0-1 marta", text: "Topilgan hujjat parchalari, matndan oldin" },
  { name: "tool", type: "0 va undan ko'p", text: "Agent bitta tizimdan ma'lumot so'rab bo'ldi" },
  { name: "text", type: "ko'p marta", text: "Javobning navbatdagi bo'lagi, ketma-ket ulanadi" },
  { name: "done", type: "oxirgi", text: "Javob to'liq keldi" },
  {
    name: "error",
    type: "oxirgi",
    text: "Javob bo'lmadi: `code`, `message`, `requestId`. HTTP status bunda ham 200 bo'ladi"
  }
];

const ERRORS: Field[] = Object.entries(PUBLIC_API_ERRORS).map(([name, [status, text]]) => ({
  name,
  type: String(status),
  text
}));

const block = (language: string, code: string) => [{ language, code }];

const SECTIONS: { id: string; title: string; content: ReactNode }[] = [
  {
    id: "start",
    title: "Boshlash",
    content: (
      <>
        <Markdown
          text={`1. Platforma administratoridan tizimingiz uchun **API kalit** oling. Administrator qaysi agentlardan foydalanishingizni ham belgilaydi.
2. Kalitni serveringizning maxfiy sozlamasiga yozing, masalan \`AGENTIC_HUB_KEY\`.
3. Agentlar ro'yxatini so'rang va kerakligining \`id\` sini oling.

Manzil: \`${API}\``}
        />
        <CodeBlock label="Agentlar ro'yxati" samples={block("curl", curlAgents(API))} />
        <CodeBlock
          label="Agentlar ro'yxati javobi"
          samples={block(
            "Javob",
            `{
  "agents": [
    {
      "id": "5a3c0c3e-2f6d-4d0b-9f5e-0f7c1f1f2a11",
      "name": "Litsenziya yordamchisi",
      "description": "Litsenziya olish tartibi bo'yicha javob beradi"
    }
  ]
}`
          )}
        />
      </>
    )
  },
  {
    id: "key",
    title: "Kalit",
    content: (
      <>
        <Markdown text="Har bir so'rovda `Authorization: Bearer <kalit>` sarlavhasi yuboriladi." />
        <Alert color="orange" icon={<WarningIcon />}>
          API faqat serverdan chaqiriladi. Kalitni brauzer yoki mobil ilova kodiga qo'ymang: uni ko'rgan har kim
          tizimingiz nomidan so'ray oladi. Brauzerdan kelgan so'rov rad etiladi.
        </Alert>
        <Markdown
          text={`Bir vaqtda ${INTEGRATION_KEYS_MAX} tagacha kalit ishlaydi. Shuning uchun kalit uzilishsiz almashtiriladi: administrator yangisini yaratadi, siz sozlamani o'zgartirasiz, keyin eskisi o'chiriladi. Kalit birovga oshkor bo'lsa, darhol administratorga ayting.`}
        />
      </>
    )
  },
  {
    id: "ask",
    title: "Savol berish",
    content: (
      <>
        <Markdown
          text={
            "`POST /agents/{id}/answers`. Javob to'liq tayyor bo'lgach keladi, bu bir necha daqiqa olishi mumkin: kutish vaqtini kamida 5 daqiqa qo'ying yoki oqimdan foydalaning."
          }
        />
        <CodeBlock label="Savol berish" samples={askSamples(API)} />
        <FieldsTable head={["Maydon", "Turi", "Izoh"]} fields={REQUEST_FIELDS} />
        <Markdown text="**Suhbat serverda saqlanmaydi.** Davomli suhbat uchun oldingi savol-javoblarni har safar `history` da o'zingiz yuborasiz." />
        <CodeBlock label="Javob" samples={block("Javob", ANSWER_EXAMPLE)} />
        <FieldsTable head={["Maydon", "Turi", "Izoh"]} fields={ANSWER_FIELDS} />
      </>
    )
  },
  {
    id: "stream",
    title: "Oqim (streaming)",
    content: (
      <>
        <Markdown
          text={
            "So'rovga `\"stream\": true` qo'shilsa, javob `text/event-stream` (SSE) bo'lib keladi va foydalanuvchi matnni yozilishi bilan ko'radi. Ulanishni uzsangiz, agent ham to'xtaydi."
          }
        />
        <CodeBlock label="Oqim" samples={streamSamples(API)} />
        <CodeBlock label="Oqim namunasi" samples={block("Javob", STREAM_EXAMPLE)} />
        <FieldsTable head={["Hodisa", "Necha marta", "Izoh"]} fields={EVENTS} />
        <Markdown
          text={`- Oqim doim \`done\` yoki \`error\` bilan tugaydi. Ikkalasi ham kelmasa, ulanish uzilgan: javob chala.
- \`: ping\` qatorlari ulanishni ushlab turadi, ularni tashlab keting.
- Tanimagan hodisalarni ham tashlab keting: keyin yangilari qo'shilishi mumkin.
- Orada nginx bo'lsa, shu manzil uchun \`proxy_buffering off\` va yetarli \`proxy_read_timeout\` qo'ying.`}
        />
      </>
    )
  },
  {
    id: "user",
    title: "Foydalanuvchi nomidan",
    content: (
      <>
        <Markdown text="Ba'zi agentlar shaxsiy ma'lumot beradigan tizimlarga ulangan, masalan vazifalar ro'yxatiga. Ular faqat savol kimniki ekani aytilganda ochiladi:" />
        <CodeBlock label="Foydalanuvchi nomidan" samples={block("So'rov", USER_EXAMPLE)} />
        <Markdown
          text={`- Buning uchun administrator integratsiyangizga ruxsat beradi. Ruxsatsiz so'rov \`USER_NOT_ALLOWED\` xatosini oladi.
- \`id\` ma'lumot beradigan tizimdagi foydalanuvchi ID si bo'lishi kerak. Qaysi ID ekanini administrator bilan kelishing.
- ID ni faqat **o'zingiz tekshirgan sessiyadan** oling. Brauzerdan kelgan qiymatni to'g'ridan to'g'ri yubormang: odam boshqaning ID sini yozib, uning ma'lumotini ko'rishi mumkin.
- \`user\` yuborilmasa, agent javob beradi, lekin shaxsiy ma'lumotli tizimlarga murojaat qilmaydi.`}
        />
      </>
    )
  },
  {
    id: "provider",
    title: "Tizimingiz agentga ma'lumot bersa",
    content: (
      <Markdown
        text={`Bu bo'lim agentlar murojaat qiladigan tizimlar (MCP server yoki REST API) uchun. Tizim foydalanuvchini qabul qilishi uchun:

1. Administrator bilan sarlavha nomini kelishing, masalan \`X-User-Id\`. Platforma har bir so'rovda platformaning o'z kaliti bilan birga shu sarlavhada foydalanuvchi ID sini yuboradi.
2. Sarlavhaga **faqat platforma kaliti bilan kelgan so'rovda** ishoning. Boshqa kalit bilan kelsa, e'tiborsiz qoldiring.
3. Javobni o'sha foydalanuvchining huquqi bo'yicha bering, kalit egasining huquqi bo'yicha emas.
4. ID topilmasa yoki foydalanuvchi bloklangan bo'lsa, \`403\` qaytaring.

Sarlavhasiz so'rov ham kelishi mumkin: administrator platformada toolni sinayotgan bo'ladi.`}
      />
    )
  },
  {
    id: "errors",
    title: "Xatolar",
    content: (
      <>
        <CodeBlock label="Xato namunasi" samples={block("Javob", ERROR_EXAMPLE)} />
        <Markdown text="Dasturda `code` ga tayaning: `message` odam o'qishi uchun, matni o'zgarishi mumkin. `fields` faqat `INVALID_REQUEST` da bo'ladi." />
        <FieldsTable head={["Kod", "HTTP", "Ma'nosi"]} fields={ERRORS} />
        <Markdown
          text={`- \`429\`: \`Retry-After\` sarlavhasida necha soniyadan keyin urinish mumkinligi yoziladi.
- \`500\` va \`503\`: biroz kutib, 2-3 marta qayta urinib ko'ring, har safar uzoqroq kuting.
- Qolgan xatolarda qayta urinish foyda bermaydi.`}
        />
      </>
    )
  },
  {
    id: "limits",
    title: "Limitlar",
    content: (
      <Markdown
        text={`Limitlar tizimingiz uchun umumiy, kalitlar soniga bog'liq emas. Ularni administrator belgilaydi.

- **Daqiqada so'rovlar**: oxirgi 60 soniyadagi savollar soni.
- **Kunlik token**: savol va javob tokenlari yig'indisi, Toshkent vaqti bilan yarim tunda yangilanadi.
- So'rov hajmi ko'pi bilan 1 MB.

Administrator so'rovlar sonini, tokenlar va xatolarni ko'radi. **Savol va javob matnlari platformada saqlanmaydi.**`}
      />
    )
  },
  {
    id: "openapi",
    title: "OpenAPI",
    content: (
      <Box fz="sm">
        Postman, Swagger UI va kod generatorlari uchun tavsif:{" "}
        <Anchor href="/api/v1/openapi.json" target="_blank" inherit>
          {API}/openapi.json
        </Anchor>
      </Box>
    )
  }
];

/** For developers of other systems: open without an account, and nothing in it is secret. */
export function ApiDocsPage() {
  useDocumentTitle("API hujjati");
  return (
    <Container size="lg" py="lg">
      <Stack gap="lg">
        <Group justify="space-between">
          <Logo />
          <ColorSchemeToggle />
        </Group>
        <PageHeader title="Agentlar API" description="O'z tizimingizdan AI agentlarga savol berish" />
        <Grid gap="lg" align="flex-start">
          <Grid.Col span={{ base: 12, sm: 4, md: 3 }} className={classes.nav}>
            <Paper component="nav" aria-label="Hujjat bo'limlari" withBorder radius="md" p={4}>
              {SECTIONS.map(({ id, title }) => (
                <NavLink key={id} component="a" href={`#${id}`} label={title} py={6} />
              ))}
            </Paper>
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 8, md: 9 }}>
            <Stack gap="lg">
              {SECTIONS.map(({ id, title, content }) => (
                <section key={id} id={id} className={classes.section}>
                  <SectionCard title={title}>{content}</SectionCard>
                </section>
              ))}
            </Stack>
          </Grid.Col>
        </Grid>
      </Stack>
    </Container>
  );
}
