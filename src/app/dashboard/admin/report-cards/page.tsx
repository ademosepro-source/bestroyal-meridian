import Link from "next/link";
import { FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth/get-current-user";
import { EmptyState } from "@/components/ui/empty-state";
import { approveReportCard, publishReportCard, regenerateAccessCode } from "@/app/dashboard/admin/report-cards/actions";
import { getAndClearFlashAccessCode } from "@/lib/auth/flash-access-code";

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  submitted: "bg-amber-50 text-amber-700",
  approved: "bg-emerald-50 text-emerald-700",
  published: "bg-navy-900 text-white",
};

export default async function AdminReportCardsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; class_id?: string }>;
}) {
  const { status, class_id } = await searchParams;
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const flashAccessCode = await getAndClearFlashAccessCode();

  const { data: allClasses } = await supabase.from("classes").select("id, name").order("order_index");

  let query = supabase
    .from("report_cards")
    .select("id, student_id, class_id, term_id, status, teacher_comment")
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status as "draft" | "submitted" | "approved" | "published");
  if (class_id) query = query.eq("class_id", class_id);

  const { data: reportCards } = await query;

  const studentIds = [...new Set((reportCards ?? []).map((r) => r.student_id))];
  const termIds = [...new Set((reportCards ?? []).map((r) => r.term_id))];

  const [{ data: students }, { data: terms }] = await Promise.all([
    studentIds.length ? supabase.from("students").select("id, first_name, surname").in("id", studentIds) : { data: [] },
    termIds.length ? supabase.from("terms").select("id, name").in("id", termIds) : { data: [] },
  ]);

  const studentById = new Map((students ?? []).map((s) => [s.id, s]));
  const termNameById = new Map((terms ?? []).map((t) => [t.id, t.name]));

  type ReportCardRow = NonNullable<typeof reportCards>[number];
  const cardsByClass = new Map<string, ReportCardRow[]>();
  for (const rc of reportCards ?? []) {
    const bucket = cardsByClass.get(rc.class_id);
    if (bucket) bucket.push(rc);
    else cardsByClass.set(rc.class_id, [rc]);
  }
  for (const bucket of cardsByClass.values()) {
    bucket.sort((a, b) => {
      const sa = studentById.get(a.student_id);
      const sb = studentById.get(b.student_id);
      return (sa?.surname ?? "").localeCompare(sb?.surname ?? "");
    });
  }
  const classGroups = (allClasses ?? [])
    .map((c) => ({ classId: c.id, className: c.name, cards: cardsByClass.get(c.id) ?? [] }))
    .filter((g) => g.cards.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-navy-900">
          Report Cards
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review what teachers submit, approve, then publish so parents can see it.
        </p>
      </div>

      {flashAccessCode && (
        <div className="rounded-2xl bg-gold-500/10 p-6 ring-1 ring-gold-500/30">
          <p className="text-sm font-semibold text-navy-900">
            Results access code for {flashAccessCode.studentName}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Give this to the pupil or parent — they&apos;ll enter it (with the admission number) at{" "}
            <span className="font-semibold">/results</span> to print this term&apos;s report card,
            newsletter, next term&apos;s bill and payment history. It stops working once the next
            term&apos;s report card is published.
          </p>
          <code className="mt-3 inline-block rounded-lg bg-white px-3.5 py-2 text-lg font-semibold tracking-wide text-navy-900">
            {flashAccessCode.code}
          </code>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {["", "submitted", "approved", "published", "draft"].map((s) => (
            <Link
              key={s || "all"}
              href={buildReportCardsHref({ status: s, class_id })}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
                (status ?? "") === s ? "bg-navy-900 text-white" : "bg-white text-navy-700 ring-1 ring-navy-900/10"
              }`}
            >
              {s || "All"}
            </Link>
          ))}
        </div>

        <form className="flex items-center gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <select
            name="class_id"
            defaultValue={class_id ?? ""}
            className="rounded-lg border border-navy-900/15 px-3 py-2 text-xs font-semibold text-navy-700 outline-none focus:border-navy-500"
          >
            <option value="">All classes</option>
            {(allClasses ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button className="rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-white hover:bg-navy-800">
            Filter
          </button>
        </form>
      </div>

      {!reportCards || reportCards.length === 0 ? (
        <EmptyState icon={FileText} title="No report cards" description="Report cards appear here once a class teacher submits them." />
      ) : (
        <div className="space-y-8">
          {classGroups.map((group) => (
            <div key={group.classId} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-900/10 pb-2">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-navy-900">
                  {group.className} <span className="text-sm font-normal text-slate-500">({group.cards.length})</span>
                </h2>
                {!class_id && (
                  <Link
                    href={buildReportCardsHref({ status, class_id: group.classId })}
                    className="text-xs font-semibold text-navy-700 hover:text-navy-900"
                  >
                    View this class only
                  </Link>
                )}
              </div>

              <div className="space-y-3">
                {group.cards.map((rc) => {
                  const student = studentById.get(rc.student_id);
                  return (
                    <div key={rc.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-navy-900/5">
                      <div>
                        <p className="font-medium text-navy-900">{student?.first_name} {student?.surname}</p>
                        <p className="text-xs text-slate-500">{termNameById.get(rc.term_id)}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${STATUS_STYLES[rc.status]}`}>{rc.status}</span>
                        <Link href={`/dashboard/report-cards/${rc.student_id}/${rc.term_id}`} className="text-sm font-semibold text-navy-700 hover:text-navy-900">
                          Preview
                        </Link>

                        {rc.status === "submitted" && profile && ["super_admin", "principal"].includes(profile.role) && (
                          <form action={approveReportCard.bind(null, rc.id)}>
                            <input type="hidden" name="principal_comment" value="" />
                            <button className="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                              Approve
                            </button>
                          </form>
                        )}

                        {rc.status === "approved" && profile?.role === "super_admin" && (
                          <form action={publishReportCard.bind(null, rc.id)}>
                            <button className="rounded-full bg-gold-500 px-4 py-1.5 text-xs font-semibold text-navy-950 hover:bg-gold-400">
                              Publish
                            </button>
                          </form>
                        )}

                        {rc.status === "published" && profile?.role === "super_admin" && (
                          <form action={regenerateAccessCode.bind(null, rc.student_id, rc.term_id)}>
                            <button className="rounded-full border border-navy-900/15 px-4 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50">
                              New Access Code
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function buildReportCardsHref({ status, class_id }: { status?: string; class_id?: string }) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (class_id) params.set("class_id", class_id);
  const qs = params.toString();
  return qs ? `/dashboard/admin/report-cards?${qs}` : "/dashboard/admin/report-cards";
}
