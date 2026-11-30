import { Text } from "@/components/Text";
import { Avatar } from "./Avatar";

type AvatarStackProps = {
  users: { id: string; name: string; url?: string | null }[];
};

const MAX_VISIBLE_AVATARS = 5;

export function AvatarStack({ users }: AvatarStackProps) {
  const visible = users.slice(0, MAX_VISIBLE_AVATARS);
  const hiddenCount = users.length - visible.length;

  return (
    <Text as="span" type="inherit" className="inline-flex items-center gap-2 font-normal">
      <Text as="span" type="inherit" className="flex -space-x-2">
        {visible.map((user) => (
          <Avatar key={user.id} name={user.name} url={user.url} size="sm" />
        ))}
      </Text>
      {hiddenCount > 0 ? (
        <Text as="span" type="inherit" className="text-xs">
          +{hiddenCount}
        </Text>
      ) : null}
    </Text>
  );
}
