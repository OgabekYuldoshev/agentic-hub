# Agentic Hub

Tashkilot tizimlari uchun AI agentlar platformasi. Hozircha tayyor: kirish (elektron pochta/parol, cookie sessiya), foydalanuvchilar, rollar va ruxsatlar (RBAC), AI modellar, agentlar, bilim bazalari, toollar va boshqa tizimlar uchun API.

## Ishga tushirish

Kerak: Node 22+, pnpm 12, ishlab turgan Docker (Compose bilan).

```sh
pnpm start
```

Buyruq `.env` ni yaratadi (yo'q bo'lsa), paketlarni o'rnatadi, Postgres :5436, SeaweedFS S3 :8336 va Qdrant :6336 ni ko'taradi, so'ng web (http://localhost:5200) va API (http://localhost:4000) ni ishga tushiradi. `Ctrl+C` web va API ni to'xtatadi, konteynerlar ishlab turadi: ularni `pnpm infra:down` to'xtatadi, ma'lumotlar saqlanadi.

API ishga tushganda migratsiyalarni qo'llaydi, ruxsatlar katalogini bazaga yozadi va administrator yo'q bo'lsa, uni yaratadi: `admin@example.com` / `Admin12345` (`.env` dagi `ADMIN_EMAIL`, `ADMIN_PASSWORD`). `NODE_ENV=production` da standart parol, secret'lar va Qdrant kaliti qabul qilinmaydi.

## Buyruqlar

| Buyruq | Vazifasi |
| --- | --- |
| `pnpm start` | Hammasini tayyorlab, dev rejimda ishga tushirish |
| `pnpm dev` | Faqat web va API (infratuzilma allaqachon ishlayotgan bo'lsa) |
| `pnpm preview` | Production build'ni lokal ishga tushirib ko'rish |
| `pnpm infra:up` / `infra:down` / `infra:logs` | Konteynerlarni ko'tarish, to'xtatish, loglari |
| `pnpm typecheck` | Barcha paketlar tiplarini tekshirish |
| `pnpm test:integration` | API testlari (`infra:up` kerak; har fayl o'z bazasini yaratib, o'chiradi) |
| `pnpm check` / `pnpm check:fix` | Biome: lint va format |
| `pnpm build` | Production build |
| `pnpm db:generate --name <nom>` | Sxema o'zgargach yangi migratsiya |

## Tuzilma

```
apps/
  api/                Hono + tRPC + Better Auth
    src/core/         env, xatolar, audit, S3 storage, Qdrant ulanishi, kalitlarni shifrlash, actor
    src/modules/      har modul: *.service.ts (qoidalar) + *.router.ts (tRPC)
    src/trpc/         signedIn, permitted("CODE") va AppRouter
    src/services.ts   modullar bir-biriga shu yerda ulanadi
  web/                Vite + React + Mantine, Feature-Sliced Design
    src/              app → pages → widgets → features → entities → shared
packages/
  contracts/          Ruxsatlar katalogi, zod sxemalar, xato kodlari (api va web uchun umumiy)
  db/                 Drizzle sxema, migratsiyalar, ulanish
```

Yangi modul: `contracts/permissions.ts` ga kodlar, `db/src/schema` ga jadvallar, `api/src/modules/<nom>` ga service va router, `trpc/router.ts` va `services.ts` ga bittadan qator.

## Kirish huquqlari qoidalari

- Foydalanuvchi ruxsatlari har so'rovda bazadan o'qiladi: bloklash va rol o'zgarishi darhol kuchga kiradi.
- Hech kim o'zida yo'q ruxsatni bera yoki ola olmaydi, `SUPER_ADMIN` ga faqat `SUPER_ADMIN` tega oladi.
- Tizim rollari (`SUPER_ADMIN`, `USER`) o'chirilmaydi; biriktirilgan rol o'chirilmaydi; bosh administrator bloklanmaydi.
- UI tugmalarni faqat yashiradi, har bir ruxsatni server tekshiradi.

## AI modellar

Ulanish (server yoki bulut xizmati) va uning modellari bazada turadi, admin ularni `/admin/ai` da boshqaradi. Turlari: `openai-compatible` (Ollama, vLLM, LM Studio) va `anthropic` (Claude). Farqini faqat `modules/ai/provider-client.ts` biladi, qolgan kod AI SDK modelini `services.aiModels.resolve(id)` dan oladi.

- API kalit bazada `AI_KEYS_SECRET` bilan shifrlangan, brauzerga qaytmaydi. Secret almashsa, kalitlarni qayta kiritish kerak.
- Server manzili o'zgarsa, kalit qayta so'raladi; redirect'lar rad etiladi: saqlangan kalit begona serverga ketmaydi.
- `isExternal` ma'lumot tarmoqdan tashqariga chiqishini bildiradi, Claude uchun doim `true`. O'chirilgan model o'rniga boshqasi avtomatik ishlatilmaydi.

## Agentlar

Agent = ko'rsatma + model. Alohida "tizim" yozuvi yo'q: agentning o'zi chegara, bilim bazalari va toollar unga biriktiriladi.

- Yaratish drawer'da: nomi, tavsifi, holati, modeli. Ko'rsatma va cheklovlar agentning o'z sahifasida (`agents.configure`); ko'rsatma yozilmaguncha agent xodimlarga ko'rinmaydi.
- Ko'rsatmaning har matni `agent_instructions` da versiya bo'lib qoladi. Eskisiga qaytish yangi versiya yaratadi.
- `internalOnly` agentga tashqi modelni ulab bo'lmaydi, u ishlatayotgan ulanishni ham "Tashqi" qilib bo'lmaydi.
- `AGENT_USE` ruxsati bor xodim hamma `ACTIVE` agentdan foydalanadi (`agents.available`), ko'rsatmasi berilmaydi. Sozlamalarni ko'rish alohida: `AGENT_READ`.
- Agent ishlatayotgan model o'chirilmaydi.

## Bilim bazalari

Agentlar javob qidiradigan hujjatlar, `/admin/knowledge` da. Bitta baza bir nechta agentga, bitta agentga bir nechta baza ulanadi. Kod `modules/knowledge` da.

1. Yuklash (PDF, .docx, .xlsx, .csv, .txt, .md): asl fayl SeaweedFS'ga, yozuvi `knowledge_documents` ga tushadi. Shu jadvalning o'zi navbat.
2. `indexer.ts` fonda navbatdagi hujjatni alohida thread'da o'qiydi, modda va bo'limlar bo'yicha bo'laklaydi, vektorini Qdrant'ga, matnini `knowledge_chunks` ga yozadi. Jarayon to'xtasa, hujjat navbatga qaytadi; embedding server ishlamasa, yarim soatcha qayta uriniladi, keyin "Xatolik".
3. Savol kelganda `search.ts` faqat ruxsat etilgan bazalardan eng yaqin 6 ta parchani topadi, `grounded-answer.ts` ularni modelga beradi. Javob manbalarni [1] ko'rinishida ko'rsatadi. "Topilmasa, taxmin qilma" qoidasi ko'rsatmada berilgan, kafolat emas.

- Embedding modeli hamma baza uchun bitta va "AI modellar" sahifasida tanlanadi (`knowledge-model.ts`). Har bir hujjat undan o'tadi, shuning uchun faqat ichki ulanishdagi model tanlanadi. Lokal: `ollama pull bge-m3`, keyin uni "Embedding" turi bilan qo'shing. Model tanlanmagan yoki o'chiq bo'lsa, hujjatlar navbatda kutadi. Almashtirilganda hujjatlar o'zi qayta ishlanadi, eski Qdrant kolleksiyasi o'chiriladi.
- Kirillcha o'zbek matni vektorga aylantirishdan oldin lotinga o'giriladi (`search-text.ts`): bge-m3 lotinchani ancha yaxshi topadi. Bo'laklash yoki shu qoida o'zgarsa, `vector-index.ts` dagi `FORMAT` ni oshiring: hujjatlar o'zi qayta ishlanadi, eski Qdrant kolleksiyasini qo'lda o'chirish kerak.
- Jadvalning har qatori ustun nomlari bilan matnga aylanadi (`parsing/table.ts`), yashirin varaqlar olinmaydi. Bu ma'lumotnoma jadvallar uchun: agent faqat topilgan parchalarni ko'radi, shuning uchun "jami", "o'rtacha" kabi hisob-kitobga yaramaydi.
- "Faqat ichki" baza faqat `internalOnly` agentga ulanadi. Buni ikkala tomondan ham buzib bo'lmaydi.
- `KNOWLEDGE_READ` va `KNOWLEDGE_MANAGE` agent ruxsatlaridan alohida. Agentga baza ulash uchun `KNOWLEDGE_READ` ham kerak. Agentdan foydalanuvchi xodim esa hujjat mazmunini javobda ko'radi.
- Agent ishlatayotgan baza o'chirilmaydi. Skaner qilingan PDF (matnsiz) rad etiladi, OCR hozircha yo'q.

## Toollar

Agentlar javob berishda murojaat qiladigan tizimlar, `/admin/tools` da. Kod `modules/tools` da.

- Ulanish ikki xil. **MCP server** toollar ro'yxatini o'zi beradi ("Toollarni yangilash"), **REST API** da har bir so'rov tool sifatida qo'lda yoziladi (to'liq URL, parametrlar, tavsif). Model toolni tavsifiga qarab tanlaydi.
- REST tizimda bir nechta domen bo'lishi mumkin. Tool va kalit faqat shu domenlarga murojaat qiladi. Yangi domen qo'shilsa, kalit qayta so'raladi. Domenning kaliti yoki ichki/tashqi belgisi boshqacha bo'lsa, uni alohida tizim qiling.
- Har bir tool "O'qiydi" yoki "O'zgartiradi" deb belgilanadi. Agentlar faqat birinchisini ishlatadi. MCP tooli server `readOnlyHint` bergan bo'lsagina ochiq keladi, qolganini administrator ochadi. Server keyin bu belgini qaytarib olsa, tool yopiladi. REST'da buni so'rov turi aytadi: `GET` o'qiydi, `PUT`, `PATCH`, `DELETE` o'zgartiradi, `POST` uchun formada belgilanadi.
- "Faqat ichki" tizim toollari faqat `internalOnly` agentga ulanadi, bunday agentga esa tashqi tizim ulanmaydi. Buni ikkala tomondan ham buzib bo'lmaydi.
- Kalit AI ulanishlardagi kabi shifrlanadi, manzil o'zgarsa qayta so'raladi, redirect'lar rad etiladi. Kalit umumiy, shuning uchun unga faqat kerakli o'qish huquqini bering.
- Har bir tool "Shaxsiy" (javobi kalit egasiga yoki foydalanuvchiga tegishli) yoki "Umumiy" (hamma uchun bir xil) bo'ladi, standart holat: shaxsiy. Shaxsiy tool API orqali faqat integratsiya foydalanuvchini aytsa va tizimda "Foydalanuvchi sarlavhasi" to'ldirilgan bo'lsa ochiladi. Kalitsiz tizim toollariga bu cheklov tegishli emas. "Sinash" da administrator kalit egasining ma'lumotini ko'radi.
- Bitta javobda model ko'pi bilan 7 marta tool chaqiradi, so'ng javob yozadi (`stream-answer.ts`). Uzun natija qisqartiriladi (`toolbox.ts`). Xatolik modelga matn bo'lib qaytadi.
- Tool uchun modelda "Tool" belgisi bo'lishi kerak. Agentga tool ulash uchun `TOOL_READ`, tizimlarni boshqarish va qo'lda sinash uchun `TOOL_MANAGE` kerak.
- Testlardagi `fake-systems.ts` rasmiy MCP SDK'da yozilgan server va REST API beradi.

## Integratsiyalar

Boshqa tizimlar agentlardan `/api/v1` orqali foydalanadi, boshqaruv `/admin/integrations` da. Kod `modules/integrations` da. Dasturchilar uchun hujjat `/docs` da, OpenAPI tavsifi `/api/v1/openapi.json` da: ikkalasi ham kirishsiz ochiq.

- Har bir tizimga bitta integratsiya va 5 tagacha kalit. Kalit bir marta ko'rsatiladi, bazada faqat SHA-256 xeshi turadi. Almashtirish: yangisini yaratish, tizimda almashtirish, eskisini o'chirish.
- Tizim faqat o'ziga biriktirilgan, holati "Faol" va ko'rsatmasi yozilgan agentdan so'raydi. Biriktirish uchun `INTEGRATION_MANAGE` va `AGENT_READ` kerak. Integratsiyaga biriktirilgan agent o'chirilmaydi.
- Suhbat saqlanmaydi: tarixni chaqiruvchi tizim yuboradi. `agent_requests` da faqat agent, natija, token, vaqt va xatolik yoziladi. Ichki xatolik matnini faqat administrator ko'radi, chaqiruvchi `AGENT_UNAVAILABLE` oladi.
- Agent statistikasi (agent sahifasida "Statistika", `AGENT_READ`) shu yozuvlardan hisoblanadi: davr bo'yicha so'rovlar, natijalar, token, vaqt, tizimlar va xatoliklar. Kun Toshkent vaqti bilan boshlanadi. "Sinash" yozilmaydi.
- Limitlar bazada hisoblanadi, shuning uchun bir nechta API nusxasida ham to'g'ri ishlaydi. Token javob oxirida ma'lum bo'ladi: boshlangan javoblar kunlik limitdan biroz oshishi mumkin.
- Foydalanuvchi nomidan so'rash (`user.id`) integratsiyada alohida yoqiladi. ID toolga sarlavha bo'lib boradi, uni tekshirish ma'lumot beradigan tizimning ishi.
- Ochiq API maydonlari, hodisalari va xato kodlari `contracts/src/integrations.ts` da. Ularga faqat qo'shiladi, nomi o'zgartirilmaydi va o'chirilmaydi. Hujjatdagi namunalar `web/src/pages/api-docs/config/samples.ts` da.

## Bosh sahifa

Platforma holati bir qarashda: muammolar, asosiy sonlar, agentlar holati va haftalik so'rovlar. Kod `modules/overview` da, har kim faqat ruxsati bor qismini ko'radi.

- Agent "Ishlamayapti": oxirgi 3 ta javobi xatolik, ko'rsatmasi yozilmagan, modeli o'chiq yoki model serveri javob bermayapti. "Muammo bor": 24 soatda javoblarining kamida 10% i xatolik yoki toollari ishlamaydi. Qoralama va o'chiq agentlar muammo hisoblanmaydi.
- AI serverlar model ro'yxatini so'rab tekshiriladi, natija bir daqiqa saqlanadi. Toollar ulangan tizimlar tekshirilmaydi.

## Production eslatmalari

- Proxy `/api/trpc` va `/api/v1` javoblarini buferlamasin (nginx: `proxy_buffering off`), aks holda model javobi oqim bilan chiqmaydi.
- Web va API bitta origin'da bo'lishi kerak (`/api` ni proxy qiling); `WEB_ORIGIN` shu manzil.
- `TRUST_PROXY=true` faqat `X-Real-IP` ni o'zi yozadigan proxy ortida.
- Login urinishlari hisobi xotirada saqlanadi: bir nechta API nusxasi uchun umumiy saqlash joyi kerak.
