import { WorkEditor } from "@/components/admin/work-editor";
import { requireAdminPage } from "@/lib/page-auth";

export const dynamic = "force-dynamic";

export default async function NewWorkPage() {
  await requireAdminPage("/admin/works/new");
  return <WorkEditor initial={null} />;
}
