"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/require-role";
import { getParentIdsForStudent, notify } from "@/lib/notifications/create";
import { generateAccessCode, hashAccessCode } from "@/lib/auth/access-code";
import { setFlashAccessCode } from "@/lib/auth/flash-access-code";

export async function approveReportCard(reportCardId: string, formData: FormData) {
  const profile = await requireRole("super_admin", "principal");
  const principalComment = String(formData.get("principal_comment") ?? "").trim() || null;

  const supabase = await createClient();
  await supabase
    .from("report_cards")
    .update({
      status: "approved",
      principal_comment: principalComment,
      approved_by: profile.id,
      approved_at: new Date().toISOString(),
    })
    .eq("id", reportCardId);

  await supabase.from("audit_logs").insert({
    actor_id: profile.id,
    action: "report_card_approved",
    entity_type: "report_card",
    entity_id: reportCardId,
  });

  revalidatePath("/dashboard/admin/report-cards");
}

export async function publishReportCard(reportCardId: string) {
  const profile = await requireRole("super_admin");

  const supabase = await createClient();
  const { data: reportCard } = await supabase
    .from("report_cards")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", reportCardId)
    .select("student_id, term_id")
    .single();

  await supabase.from("audit_logs").insert({
    actor_id: profile.id,
    action: "report_card_published",
    entity_type: "report_card",
    entity_id: reportCardId,
  });

  if (reportCard) {
    const parentIds = await getParentIdsForStudent(supabase, reportCard.student_id);
    await notify(supabase, parentIds, {
      type: "report_card",
      title: "Your child's report card is now available",
      link: `/dashboard/report-cards/${reportCard.student_id}/${reportCard.term_id}`,
    });

    await issueAccessCode(reportCard.student_id, reportCard.term_id);
  }

  revalidatePath("/dashboard/admin/report-cards");
  // A redirect (even back to the same page) is what lets the next render
  // read and clear the flash-access-code cookie set above — Next.js only
  // allows cookie writes during a Server Action or the render it redirects
  // into, not an ordinary revalidated re-render.
  redirect("/dashboard/admin/report-cards");
}

/**
 * Generates a fresh results-access code for a student and term, replacing
 * any earlier one (this is what makes an older term's code stop working
 * once a newer report card is published). The plaintext code is only ever
 * shown once, via the flash cookie — only its hash is stored.
 */
async function issueAccessCode(studentId: string, termId: string) {
  const code = generateAccessCode();
  const codeHash = await hashAccessCode(code);

  const admin = createAdminClient();
  const { error } = await admin
    .from("access_codes")
    .upsert({ student_id: studentId, term_id: termId, code_hash: codeHash }, { onConflict: "student_id" });

  if (error) return;

  const { data: student } = await admin.from("students").select("first_name, surname").eq("id", studentId).maybeSingle();
  if (student) {
    await setFlashAccessCode(`${student.first_name} ${student.surname}`, code);
  }
}

/**
 * Issues a new code for a student whose report card is already published —
 * for when the original slip is lost. Super-admin-only, matching who may
 * publish in the first place.
 */
export async function regenerateAccessCode(studentId: string, termId: string) {
  await requireRole("super_admin");
  await issueAccessCode(studentId, termId);
  revalidatePath("/dashboard/admin/report-cards");
  redirect("/dashboard/admin/report-cards");
}
