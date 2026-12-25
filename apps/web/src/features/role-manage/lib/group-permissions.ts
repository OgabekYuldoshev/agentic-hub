import { PERMISSION_CODES, PERMISSION_GROUPS, PERMISSIONS, type PermissionGroup } from "@agentic-hub/contracts";

const CATALOGUE = PERMISSION_CODES.map((code) => ({ code, ...PERMISSIONS[code] }));

/** The permission catalogue by section, in its own order, matching `search` by label or code. */
export function groupPermissions(search: string) {
  const needle = search.trim().toLowerCase();
  const matching = CATALOGUE.filter(
    ({ code, label }) => label.toLowerCase().includes(needle) || code.toLowerCase().includes(needle)
  );
  return (Object.keys(PERMISSION_GROUPS) as PermissionGroup[])
    .map((key) => ({
      key,
      label: PERMISSION_GROUPS[key],
      permissions: matching.filter(({ group }) => group === key)
    }))
    .filter((group) => group.permissions.length > 0);
}
