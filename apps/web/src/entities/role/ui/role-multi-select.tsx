import { useQuery } from "@tanstack/react-query";

import { trpc } from "@/shared/api";
import { CheckboxSelect, type CheckboxSelectProps } from "@/shared/ui/checkbox-select";

interface RoleMultiSelectProps extends Omit<CheckboxSelectProps<string>, "options" | "value"> {
  value?: string[];
}

/** Picks roles by id, shows their names. */
export function RoleMultiSelect({ value = [], ...props }: RoleMultiSelectProps) {
  const { data: roles = [], isPending } = useQuery(trpc.roles.options.queryOptions());

  return (
    <CheckboxSelect
      label="Rollar"
      placeholder="Rol tanlang"
      searchable
      nothingFoundMessage="Rol topilmadi"
      disabled={isPending}
      {...props}
      value={value}
      options={roles.map((role) => ({ value: role.id, label: role.name }))}
    />
  );
}
