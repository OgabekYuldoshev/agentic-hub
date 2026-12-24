import { useEffect } from "react";

import { APP_NAME } from "../config/app.ts";

/** Browser tab title of the current page, as "Rollar · Adliya Agents". */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`;
  }, [title]);
}
