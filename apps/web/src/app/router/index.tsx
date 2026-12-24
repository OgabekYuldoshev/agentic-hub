import { createBrowserRouter } from "react-router";

import { ErrorPage } from "@/pages/error";

import { onSessionLost } from "@/shared/api";
import {
  agentPath,
  integrationPath,
  knowledgeBasePath,
  knowledgeDocumentPath,
  loginPath,
  ROUTES,
  toolServerPath
} from "@/shared/config/routes.ts";
import { PageLoader } from "@/shared/ui/page-loader";

import { AuthLayout } from "../layouts/auth-layout.tsx";
import { DashboardLayout } from "../layouts/dashboard-layout.tsx";
import { RootLayout } from "../layouts/root-layout.tsx";
import { requireAuth, requireGuest, requirePermission } from "./guards.ts";

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <PageLoader />,
    children: [
      {
        // Protected area: everything here needs a session
        loader: requireAuth,
        element: <DashboardLayout />,
        children: [
          {
            // Errors (403 of requirePermission included) render inside the shell, so the menu stays usable
            errorElement: <ErrorPage />,
            children: [
              { path: ROUTES.home, lazy: async () => ({ Component: (await import("@/pages/home")).HomePage }) },
              {
                path: `${ROUTES.profile}/:section?`,
                lazy: async () => ({ Component: (await import("@/pages/profile")).ProfilePage })
              },
              {
                path: ROUTES.users,
                loader: requirePermission("USER_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-users")).UsersPage })
              },
              {
                path: ROUTES.roles,
                loader: requirePermission("ROLE_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-roles")).RolesPage })
              },
              {
                path: `${ROUTES.ai}/:section?`,
                loader: requirePermission("AI_MODEL_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-ai")).AiPage })
              },
              {
                path: ROUTES.agents,
                loader: requirePermission("AGENT_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-agents")).AgentsPage })
              },
              {
                path: agentPath(":id"),
                loader: requirePermission("AGENT_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-agents")).AgentPage })
              },
              {
                path: ROUTES.knowledge,
                loader: requirePermission("KNOWLEDGE_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-knowledge")).KnowledgeBasesPage })
              },
              {
                path: knowledgeBasePath(":id"),
                loader: requirePermission("KNOWLEDGE_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-knowledge")).KnowledgeBasePage })
              },
              {
                path: knowledgeDocumentPath(":baseId", ":id"),
                loader: requirePermission("KNOWLEDGE_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-knowledge")).KnowledgeDocumentPage })
              },
              {
                path: ROUTES.tools,
                loader: requirePermission("TOOL_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-tools")).ToolServersPage })
              },
              {
                path: toolServerPath(":id"),
                loader: requirePermission("TOOL_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-tools")).ToolServerPage })
              },
              {
                path: ROUTES.integrations,
                loader: requirePermission("INTEGRATION_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-integrations")).IntegrationsPage })
              },
              {
                path: integrationPath(":id"),
                loader: requirePermission("INTEGRATION_READ"),
                lazy: async () => ({ Component: (await import("@/pages/admin-integrations")).IntegrationPage })
              },
              {
                path: "*",
                loader: () => {
                  throw new Response(null, { status: 404 });
                }
              }
            ]
          }
        ]
      },
      { path: ROUTES.apiDocs, lazy: async () => ({ Component: (await import("@/pages/api-docs")).ApiDocsPage }) },
      {
        loader: requireGuest,
        element: <AuthLayout />,
        children: [{ path: ROUTES.login, lazy: async () => ({ Component: (await import("@/pages/login")).LoginPage }) }]
      }
    ]
  }
]);

/**
 * The session ended while a page was open: to the login page, and back here afterwards. A full page load, so nothing of
 * the previous user stays in memory (the guards would also still see them in the cache).
 */
onSessionLost(() => {
  const { pathname, search } = router.state.location;
  if (!router.state.initialized || pathname === ROUTES.login) return;
  window.location.replace(loginPath(pathname + search));
});
