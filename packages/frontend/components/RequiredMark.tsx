import { Text } from "@/components/Text";
export function RequiredMark() {
  return (
    <Text as="span" type="danger" title="Required" aria-hidden="true">
      *
    </Text>
  );
}
