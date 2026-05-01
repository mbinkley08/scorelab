import { requireStudentProfile } from "@/lib/dal";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireStudentProfile();
  return <>{children}</>;
}
