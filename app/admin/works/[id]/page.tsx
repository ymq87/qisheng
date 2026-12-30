import { notFound } from "next/navigation";
import { WorkEditor } from "@/components/admin/work-editor";
import { getAdminWork } from "@/lib/admin";
import { requireAdminPage } from "@/lib/page-auth";

export const dynamic = "force-dynamic";

export default async function EditWorkPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage("/admin/works");
  const { id } = await params;
  const work = await getAdminWork(id);
  if (!work) notFound();
  return <WorkEditor key={work.id} initial={work} />;
}
