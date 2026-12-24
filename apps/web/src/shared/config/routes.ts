export const ROUTES = {
  home: "/",
  login: "/login",
  profile: "/profile",
  users: "/admin/users",
  roles: "/admin/roles"
} as const;

/** The login page that comes back to `returnTo` afterwards. */
export const loginPath = (returnTo: string) =>
  returnTo === ROUTES.home ? ROUTES.login : `${ROUTES.login}?${new URLSearchParams({ returnTo })}`;

export const PROFILE_SECTIONS = ["details", "security"] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

/** `/profile/security`: a section of one's own account. */
export const profilePath = (section: ProfileSection = "details") => `${ROUTES.profile}/${section}`;
