export const ROUTES = {
  home: "/",
  login: "/login",
  profile: "/profile",
  users: "/admin/users",
  roles: "/admin/roles",
  ai: "/admin/ai",
  agents: "/admin/agents",
  knowledge: "/admin/knowledge"
} as const;

/** The login page that comes back to `returnTo` afterwards. */
export const loginPath = (returnTo: string) =>
  returnTo === ROUTES.home ? ROUTES.login : `${ROUTES.login}?${new URLSearchParams({ returnTo })}`;

export const PROFILE_SECTIONS = ["details", "security"] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

/** `/profile/security`: a section of one's own account. */
export const profilePath = (section: ProfileSection = "details") => `${ROUTES.profile}/${section}`;

export const AI_SECTIONS = ["models", "providers"] as const;
export type AiSection = (typeof AI_SECTIONS)[number];

/** `/admin/ai/providers`: the models agents may use, or the servers behind them. */
export const aiPath = (section: AiSection = "models") => `${ROUTES.ai}/${section}`;

/** An agent's own page. */
export const agentPath = (id: string) => `${ROUTES.agents}/${id}`;

export const KNOWLEDGE_SECTIONS = ["documents", "search"] as const;
export type KnowledgeSection = (typeof KNOWLEDGE_SECTIONS)[number];

/** `/admin/knowledge/:id/search`: a knowledge base's documents, or a trial of the search in them. */
export const knowledgeBasePath = (id: string, section: KnowledgeSection = "documents") =>
  section === "documents" ? `${ROUTES.knowledge}/${id}` : `${ROUTES.knowledge}/${id}/${section}`;
