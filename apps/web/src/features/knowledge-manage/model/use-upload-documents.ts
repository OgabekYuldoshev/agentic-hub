import { useState } from "react";
import { KNOWLEDGE_FILE_EXTENSIONS, KNOWLEDGE_FILE_TYPES, MAX_FILE_SIZE } from "@agentic-hub/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { getErrorMessage, trpc, trpcClient } from "@/shared/api";

export interface RefusedFile {
  name: string;
  reason: string;
}

/** What the server would refuse anyway, told before the file is sent. */
function reasonToRefuse({ name, size }: File): string | null {
  if (!KNOWLEDGE_FILE_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension)))
    return `faqat ${KNOWLEDGE_FILE_TYPES} fayllari qabul qilinadi`;
  if (size === 0) return "fayl bo'sh";
  if (size > MAX_FILE_SIZE) return `hajmi ${MAX_FILE_SIZE / 1024 / 1024} MB dan katta`;
  return null;
}

/** Sends files one after another; one that is refused does not stop the rest. */
export function useUploadDocuments(knowledgeBaseId: string) {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [refused, setRefused] = useState<RefusedFile[]>([]);

  const { mutate, isPending } = useMutation({
    meta: { silentError: true },
    mutationFn: async (files: File[]) => {
      setRefused([]);
      let taken = 0;
      for (const [index, file] of files.entries()) {
        setProgress({ done: index, total: files.length });
        const refuse = (reason: string) => setRefused((all) => [...all, { name: file.name, reason }]);
        const reason = reasonToRefuse(file);
        if (reason) {
          refuse(reason);
          continue;
        }
        const form = new FormData();
        form.set("knowledgeBaseId", knowledgeBaseId);
        form.set("file", file);
        try {
          await trpcClient.knowledge.documents.upload.mutate(form);
          taken += 1;
          void queryClient.invalidateQueries({ queryKey: trpc.knowledge.pathKey() });
        } catch (error) {
          refuse(getErrorMessage(error));
        }
      }
      return taken;
    },
    onSuccess: (taken) => {
      if (taken > 0) toast.success(`${taken} ta hujjat yuklandi`);
    },
    onSettled: () => setProgress(null)
  });

  const upload = (files: File[]) => {
    if (files.length > 0 && !isPending) mutate(files);
  };
  return { upload, progress, refused, dismiss: () => setRefused([]) };
}

export type DocumentUploads = ReturnType<typeof useUploadDocuments>;
