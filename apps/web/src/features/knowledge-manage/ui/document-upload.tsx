import { type DragEvent, useState } from "react";
import { KNOWLEDGE_FILE_EXTENSIONS, MAX_FILE_SIZE } from "@adliya/contracts";
import { Alert, Button, FileButton, Group, List, Stack, Text } from "@mantine/core";
import { FileArrowUpIcon, UploadSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";

import { useUploadDocuments } from "../model/use-upload-documents.ts";
import classes from "./document-upload.module.scss";

/** Files dropped here or chosen by the button go into the base. */
export function DocumentUpload({ knowledgeBaseId }: { knowledgeBaseId: string }) {
  const { upload, progress, refused, dismiss } = useUploadDocuments(knowledgeBaseId);
  const [over, setOver] = useState(false);
  const busy = progress !== null;

  const send = (files: File[]) => {
    if (files.length > 0 && !busy) upload(files);
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    send([...event.dataTransfer.files]);
  };

  return (
    <Stack gap="sm">
      <section
        aria-label="Hujjat yuklash"
        className={classes.zone}
        data-over={over || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <Group justify="space-between" gap="sm">
          <Group gap="sm" wrap="nowrap" miw={0}>
            <FileArrowUpIcon size={28} className={classes.icon} />
            <Stack gap={0}>
              <Text size="sm" fw={500} role="status">
                {progress
                  ? `Yuklanmoqda: ${progress.done + 1} / ${progress.total}`
                  : "Fayllarni shu yerga tashlang yoki tanlang"}
              </Text>
              <Text size="xs" c="dimmed">
                PDF, Word (.docx), matn (.txt, .md), har biri {MAX_FILE_SIZE / 1024 / 1024} MB gacha. Skaner qilingan
                PDF o'qilmaydi
              </Text>
            </Stack>
          </Group>
          <FileButton multiple accept={KNOWLEDGE_FILE_EXTENSIONS.join(",")} onChange={send} disabled={busy}>
            {(props) => (
              <Button {...props} leftSection={<UploadSimpleIcon />} loading={busy}>
                Yuklash
              </Button>
            )}
          </FileButton>
        </Group>
      </section>
      {refused.length > 0 && (
        <Alert
          color="red"
          variant="light"
          icon={<WarningCircleIcon />}
          title={`${refused.length} ta fayl yuklanmadi`}
          withCloseButton
          closeButtonLabel="Yopish"
          onClose={dismiss}
        >
          <List size="sm">
            {refused.map(({ name, reason }, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: two files of different folders may share a name
              <List.Item key={index}>
                {name}: {reason}
              </List.Item>
            ))}
          </List>
        </Alert>
      )}
    </Stack>
  );
}
