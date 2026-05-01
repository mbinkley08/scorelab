import { requireParentUser } from "@/lib/dal";

export default async function ParentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireParentUser();
  return <>{children}</>;
}
