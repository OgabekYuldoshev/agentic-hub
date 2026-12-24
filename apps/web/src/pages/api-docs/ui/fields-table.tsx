import { Code, Table, Text } from "@mantine/core";

import { Markdown } from "@/shared/ui/markdown";

export interface Field {
  name: string;
  type: string;
  /** Markdown */
  text: string;
}

export function FieldsTable({ head, fields }: { head: [string, string, string]; fields: Field[] }) {
  return (
    <Table.ScrollContainer minWidth={520}>
      <Table verticalSpacing="xs">
        <Table.Thead>
          <Table.Tr>
            {head.map((title) => (
              <Table.Th key={title}>{title}</Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {fields.map(({ name, type, text }) => (
            <Table.Tr key={name}>
              <Table.Td>
                <Code>{name}</Code>
              </Table.Td>
              <Table.Td>
                <Text size="xs" c="dimmed">
                  {type}
                </Text>
              </Table.Td>
              <Table.Td>
                <Markdown text={text} />
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
