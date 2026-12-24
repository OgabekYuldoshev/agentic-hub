import { Avatar } from "@mantine/core";

import type { User } from "../model/types.ts";

/** The user's initials on a colour made from their name. */
export function UserAvatar({ user, size = 32 }: { user: Pick<User, "fullName">; size?: number }) {
  return <Avatar name={user.fullName} alt={user.fullName} color="initials" radius="100%" size={size} />;
}
