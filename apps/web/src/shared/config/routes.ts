export const ROUTES = {
  home: "/",
  login: "/login",
  profile: "/profile",
  users: "/admin/users",
  roles: "/admin/roles",
  ai: "/admin/ai",
  agents: "/admin/agents"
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

/** `/admin/agents/new` or an agent's own page. */
export const agentPath = (id: string | "new") => `${ROUTES.agents}/${id}`;
