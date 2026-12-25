import { type DragEvent, type ReactNode, useState } from "react";
import { KNOWLEDGE_FILE_EXTENSIONS, KNOWLEDGE_FILE_TYPES, MAX_FILE_SIZE } from "@agentic-hub/contracts";
import { Alert, Button, FileButton, List, Stack, Tooltip } from "@mantine/core";
import { UploadSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";

import type { DocumentUploads } from "../model/use-upload-documents.ts";
import classes from "./document-upload.module.scss";

export const UPLOAD_HINT = `${KNOWLEDGE_FILE_TYPES}, har biri ${MAX_FILE_SIZE / 1024 / 1024} MB gacha. Skaner qilingan PDF o'qilmaydi`;

export function DocumentUploadButton({ uploads: { upload, progress } }: { uploads: DocumentUploads }) {
  const busy = progress !== null;
  return (
    <FileButton multiple accept={KNOWLEDGE_FILE_EXTENSIONS.join(",")} onChange={upload} disabled={busy}>
      {(props) => (
        <Tooltip label={UPLOAD_HINT} multiline maw={320}>
          <Button {...props} leftSection={<UploadSimpleIcon />} disabled={busy}>
            {progress ? `Yuklanmoqda ${progress.done + 1} / ${progress.total}` : "Yuklash"}
          </Button>
        </Tooltip>
      )}
    </FileButton>
  );
}

/** Takes files dropped anywhere over `children`, and tells which files were refused, however they were chosen. */
export function DocumentDropZone({ uploads, children }: { uploads: DocumentUploads; children: ReactNode }) {
  const { upload, refused, dismiss } = uploads;
  const [over, setOver] = useState(false);

  return (
    <Stack
      component="section"
      gap="sm"
      aria-label="Hujjatlar"
      className={classes.zone}
      data-over={over || undefined}
      onDragOver={(event: DragEvent) => {
        event.preventDefault();
        if (event.dataTransfer.types.includes("Files")) setOver(true);
      }}
      onDragLeave={(event: DragEvent) => {
        // Moving over a child also "leaves" the zone
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event: DragEvent) => {
        event.preventDefault();
        setOver(false);
        upload([...event.dataTransfer.files]);
      }}
    >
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
      {children}
    </Stack>
  );
}
