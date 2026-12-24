import { Badge } from "@mantine/core";

/** Its documents never leave the ministry's network. */
export function InternalOnlyBadge() {
  return (
    <Badge variant="light" color="teal" style={{ flexShrink: 0 }}>
      Faqat ichki
    </Badge>
  );
}
