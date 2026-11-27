"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashAccessCode } from "@/lib/auth/access-code";
import { createResultsSession, clearResultsSession } from "@/lib/auth/results-session";

const GENERIC_ERROR = "That admission number and code don't match. Please check and try again.";

export async function verifyAccessCode(formData: FormData) {
  const admissionNumber = String(formData.get("admission_number") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim();

  if (!admissionNumber || !code) {
    redirect(`/results?error=${encodeURIComponent("Enter both the admission number and the access code.")}`);
  }

  const admin = createAdminClient();

  const { data: student } = await admin
    .from("students")
    .select("id")
    .eq("admission_number", admissionNumber)
    .maybeSingle();

  if (!student) {
    redirect(`/results?error=${encodeURIComponent(GENERIC_ERROR)}`);
  }

  const { data: accessCode } = await admin
    .from("access_codes")
    .select("term_id, code_hash")
    .eq("student_id", student.id)
    .maybeSingle();

  if (!accessCode) {
    redirect(`/results?error=${encodeURIComponent(GENERIC_ERROR)}`);
  }

  const submittedHash = await hashAccessCode(code);
  if (submittedHash !== accessCode.code_hash) {
    redirect(`/results?error=${encodeURIComponent(GENERIC_ERROR)}`);
  }

  await createResultsSession({ studentId: student.id, termId: accessCode.term_id });
  redirect("/results/view");
}

export async function endResultsSession() {
  await clearResultsSession();
  redirect("/results");
}
