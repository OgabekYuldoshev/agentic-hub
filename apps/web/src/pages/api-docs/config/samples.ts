/** Examples of the documentation, by language. `AGENT_ID` and the environment variable are for the reader to fill in. */
export interface Sample {
  language: string;
  code: string;
}

export const curlAgents = (api: string) => `curl ${api}/agents \\
  -H "Authorization: Bearer $ADLIYA_AGENTS_KEY"`;

export const askSamples = (api: string): Sample[] => [
  {
    language: "curl",
    code: `curl ${api}/agents/AGENT_ID/answers \\
  -H "Authorization: Bearer $ADLIYA_AGENTS_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "question": "Uning muddati qancha?",
    "history": [
      { "question": "Litsenziya nima?", "answer": "Litsenziya - bu ruxsatnoma." }
    ]
  }'`
  },
  {
    language: "TypeScript",
    code: `const response = await fetch("${api}/agents/AGENT_ID/answers", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.ADLIYA_AGENTS_KEY}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({ question: "Litsenziya olish uchun nima kerak?" }),
  signal: AbortSignal.timeout(300_000)
});
const body = await response.json();
if (!response.ok) throw new Error(\`\${body.code}: \${body.message}\`);

console.log(body.answer);
for (const source of body.sources) console.log(\`[\${source.number}] \${source.document}\`);`
  },
  {
    language: "Python",
    code: `import os

import requests

response = requests.post(
    "${api}/agents/AGENT_ID/answers",
    headers={"Authorization": f"Bearer {os.environ['ADLIYA_AGENTS_KEY']}"},
    json={"question": "Litsenziya olish uchun nima kerak?"},
    timeout=300,
)
body = response.json()
if not response.ok:
    raise RuntimeError(f"{body['code']}: {body['message']}")

print(body["answer"])
for source in body["sources"]:
    print(f"[{source['number']}] {source['document']}")`
  },
  {
    language: "Java",
    code: `import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

public class AskAgent {
    public static void main(String[] args) throws Exception {
        // Matnni qo'lda ulamang: JSON ni Jackson yoki Gson bilan tuzing
        String json = "{\\"question\\": \\"Litsenziya olish uchun nima kerak?\\"}";
        HttpRequest request = HttpRequest.newBuilder(URI.create("${api}/agents/AGENT_ID/answers"))
                .header("Authorization", "Bearer " + System.getenv("ADLIYA_AGENTS_KEY"))
                .header("Content-Type", "application/json")
                .timeout(Duration.ofMinutes(5))
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();
        HttpResponse<String> response = HttpClient.newHttpClient()
                .send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) throw new IllegalStateException(response.body());
        System.out.println(response.body());
    }
}`
  }
];

export const streamSamples = (api: string): Sample[] => [
  {
    language: "curl",
    code: `curl -N ${api}/agents/AGENT_ID/answers \\
  -H "Authorization: Bearer $ADLIYA_AGENTS_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "question": "Litsenziya olish uchun nima kerak?", "stream": true }'`
  },
  {
    language: "TypeScript",
    code: `const response = await fetch("${api}/agents/AGENT_ID/answers", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.ADLIYA_AGENTS_KEY}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({ question: "Litsenziya olish uchun nima kerak?", stream: true })
});
if (!response.ok || !response.body) throw new Error(await response.text());

let buffer = "";
let finished = false;
for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
  buffer += chunk;
  const blocks = buffer.split("\\n\\n");
  // Oxirgi bo'lak hali to'liq kelmagan bo'lishi mumkin
  buffer = blocks.pop() ?? "";
  for (const block of blocks) {
    const event = /^event: (.+)$/m.exec(block)?.[1];
    const data = /^data: (.+)$/m.exec(block)?.[1];
    // ": ping" qatorlari ulanishni ushlab turadi
    if (!event || !data) continue;
    const value = JSON.parse(data);
    if (event === "text") process.stdout.write(value.text);
    if (event === "error") throw new Error(\`\${value.code}: \${value.message}\`);
    if (event === "done") finished = true;
  }
}
if (!finished) throw new Error("Ulanish javob tugamasdan uzildi");`
  },
  {
    language: "Python",
    code: `import json
import os

import requests

finished = False
with requests.post(
    "${api}/agents/AGENT_ID/answers",
    headers={"Authorization": f"Bearer {os.environ['ADLIYA_AGENTS_KEY']}"},
    json={"question": "Litsenziya olish uchun nima kerak?", "stream": True},
    stream=True,
    timeout=60,
) as response:
    if not response.ok:
        raise RuntimeError(response.text)
    event = None
    for raw in response.iter_lines():
        line = raw.decode("utf-8")
        if line.startswith("event: "):
            event = line[7:]
        elif line.startswith("data: "):
            value = json.loads(line[6:])
            if event == "text":
                print(value["text"], end="", flush=True)
            elif event == "error":
                raise RuntimeError(f"{value['code']}: {value['message']}")
            elif event == "done":
                finished = True
if not finished:
    raise RuntimeError("Ulanish javob tugamasdan uzildi")`
  },
  {
    language: "Java",
    code: `import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.stream.Stream;

public class StreamAgent {
    public static void main(String[] args) throws Exception {
        String json = "{\\"question\\": \\"Litsenziya olish uchun nima kerak?\\", \\"stream\\": true}";
        HttpRequest request = HttpRequest.newBuilder(URI.create("${api}/agents/AGENT_ID/answers"))
                .header("Authorization", "Bearer " + System.getenv("ADLIYA_AGENTS_KEY"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();
        HttpResponse<Stream<String>> response = HttpClient.newHttpClient()
                .send(request, HttpResponse.BodyHandlers.ofLines());
        String[] event = {""};
        try (Stream<String> lines = response.body()) {
            if (response.statusCode() != 200)
                throw new IllegalStateException(String.join("\\n", lines.toList()));
            lines.forEach(line -> {
                if (line.startsWith("event: ")) event[0] = line.substring(7);
                // Har bir data qatori JSON: uni Jackson yoki Gson bilan o'qing
                if (line.startsWith("data: ")) System.out.println(event[0] + " " + line.substring(6));
            });
        }
        if (!event[0].equals("done")) throw new IllegalStateException("Javob tugamadi: " + event[0]);
    }
}`
  }
];

export const ANSWER_EXAMPLE = `{
  "requestId": "0b7f5c1e-6f0a-4c55-9d0c-5a1d1f0f7a10",
  "answer": "Ariza va davlat boji to'langani haqidagi hujjat kerak [1].",
  "truncated": false,
  "sources": [
    {
      "number": 1,
      "document": "Litsenziyalash nizomi.pdf",
      "page": 4,
      "heading": "2-bob. Hujjatlar",
      "text": "Ariza beruvchi quyidagi hujjatlarni taqdim etadi..."
    }
  ],
  "tools": [
    { "title": "Litsenziyani topish", "system": "Litsenziya", "ok": true }
  ],
  "usage": { "inputTokens": 1840, "outputTokens": 96 }
}`;

export const STREAM_EXAMPLE = `event: sources
data: {"sources":[{"number":1,"document":"Litsenziyalash nizomi.pdf","page":4,"heading":null,"text":"..."}]}

event: tool
data: {"title":"Litsenziyani topish","system":"Litsenziya","ok":true}

event: text
data: {"text":"Ariza va davlat boji "}

event: text
data: {"text":"to'langani haqidagi hujjat kerak [1]."}

event: done
data: {"requestId":"0b7f5c1e-...","truncated":false,"usage":{"inputTokens":1840,"outputTokens":96}}`;

export const ERROR_EXAMPLE = `{
  "code": "INVALID_REQUEST",
  "message": "So'rov noto'g'ri tuzilgan",
  "fields": { "question": "Savol bo'sh" }
}`;

export const USER_EXAMPLE = `{
  "question": "Menga biriktirilgan vazifalar qaysilar?",
  "user": { "id": "12345" }
}`;
