import { Navigate, useNavigate, useParams } from "react-router";
import { Stack, Tabs } from "@mantine/core";

import { AI_SECTIONS, type AiSection, aiPath } from "@/shared/config/routes.ts";
import { useDocumentTitle } from "@/shared/lib";
import { PageHeader } from "@/shared/ui/page-header";

import { ModelsSection } from "./models-section.tsx";
import { ProvidersSection } from "./providers-section.tsx";

const LABELS: Record<AiSection, string> = { models: "Modellar", providers: "Ulanishlar" };

/** `/admin/ai/:section`: which AI models the agents may use and where they run. */
export function AiPage() {
  const { section: param } = useParams();
  const navigate = useNavigate();
  const section = AI_SECTIONS.find((value) => value === param);
  useDocumentTitle("AI modellar");

  if (!section) return <Navigate to={aiPath()} replace />;

  const tabs = (
    <Tabs value={section} onChange={(value) => void navigate(aiPath(value as AiSection))}>
      <Tabs.List aria-label="AI modellar bo'limlari">
        {AI_SECTIONS.map((value) => (
          <Tabs.Tab key={value} value={value}>
            {LABELS[value]}
          </Tabs.Tab>
        ))}
      </Tabs.List>
    </Tabs>
  );

  return (
    <Stack gap="md">
      <PageHeader title="AI modellar" description="Agentlar ishlatadigan modellar va ular turgan serverlar" />
      {section === "models" ? <ModelsSection tabs={tabs} /> : <ProvidersSection tabs={tabs} />}
    </Stack>
  );
}
