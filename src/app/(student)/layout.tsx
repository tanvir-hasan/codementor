import type { ReactNode } from "react";
import { requireUser } from "@/features/auth/require-user";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: ReactNode }) {
  await requireUser();
  return children;
}
