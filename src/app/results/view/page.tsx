import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { PageHeader } from "@/components/layout/page-header";
import { Container } from "@/components/ui/container";
import { createAdminClient } from "@/lib/supabase/admin";
import { getResultsSession } from "@/lib/auth/results-session";
import { endResultsSession } from "@/app/results/actions";
import { formatNaira, invoiceTotal, outstandingBalance } from "@/lib/finance/invoices";
import { getSchoolSettings } from "@/lib/data/school-settings";

export const metadata: Metadata = { title: "Results Access" };

export default async function ResultsViewPage() {
  const session = await getResultsSession();
  if (!session) redirect("/results");
  const settings = await getSchoolSettings();

  const admin = createAdminClient();
  const { studentId, termId } = session;

  const { data: reportCard } = await admin
    .from("report_cards")
    .select("id")
    .eq("student_id", studentId)
    .eq("term_id", termId)
    .eq("status", "published")
    .maybeSingle();

  // The code is only ever issued alongside a publish, but the session could
  // outlive the report card being unpublished or the code being replaced.
  if (!reportCard) redirect("/results");

  const [{ data: student }, { data: term }, { data: allTerms }, { data: newsletters }] = await Promise.all([
    admin.from("students").select("first_name, surname, admission_number, class_id").eq("id", studentId).single(),
    admin.from("terms").select("name, session_id, start_date").eq("id", termId).single(),
    admin.from("terms").select("id, name, start_date").order("start_date"),
    admin.from("announcements").select("id, title, body, published_at").eq("term_id", termId).order("published_at", { ascending: false }),
  ]);

  const [{ data: classRow }, { data: session_ }] = await Promise.all([
    student?.class_id ? admin.from("classes").select("name").eq("id", student.class_id).maybeSingle() : Promise.resolve({ data: null }),
    term ? admin.from("academic_sessions").select("name").eq("id", term.session_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const nextTerm = (() => {
    if (!allTerms) return null;
    const index = allTerms.findIndex((t) => t.id === termId);
    return index >= 0 ? (allTerms[index + 1] ?? null) : null;
  })();

  const { data: concludedInvoice } = await admin
    .from("invoices")
    .select("id")
    .eq("student_id", studentId)
    .eq("term_id", termId)
    .maybeSingle();

  const { data: concludedPayments } = concludedInvoice
    ? await admin
        .from("payments")
        .select("id, amount, created_at, status")
        .eq("invoice_id", concludedInvoice.id)
        .eq("status", "successful")
        .order("created_at", { ascending: false })
    : { data: [] };

  const { data: nextInvoice } = nextTerm
    ? await admin.from("invoices").select("id").eq("student_id", studentId).eq("term_id", nextTerm.id).maybeSingle()
    : { data: null };

  let nextBillSummary: { total: number; outstanding: number } | null = null;
  if (nextInvoice) {
    const [{ data: items }, { data: payments }] = await Promise.all([
      admin.from("invoice_items").select("amount").eq("invoice_id", nextInvoice.id),
      admin.from("payments").select("amount, status").eq("invoice_id", nextInvoice.id),
    ]);
    nextBillSummary = {
      total: invoiceTotal(items ?? []),
      outstanding: outstandingBalance(items ?? [], payments ?? []),
    };
  }

  return (
    <>
      <Navbar />
      <main className="flex-1">
        <PageHeader
          eyebrow={`${student?.first_name} ${student?.surname} — Adm. No. ${student?.admission_number}`}
          title={`${term?.name}, ${session_?.name}`}
          description={classRow?.name ?? undefined}
        />
        <Container className="max-w-3xl space-y-5 py-16">
          <Card
            title="Termly Result"
            description="This term's full report card, ready to view or print."
            href={`/dashboard/report-cards/${studentId}/${termId}`}
            linkLabel="View Report Card"
          />

          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-navy-900/5">
            <h2 className="font-semibold text-navy-900">End of Term Newsletter</h2>
            {!newsletters || newsletters.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">No newsletter has been published for this term yet.</p>
            ) : (
              <div className="mt-3 space-y-4">
                {newsletters.map((n) => (
                  <div key={n.id} className="border-t border-navy-900/5 pt-4 first:border-0 first:pt-0">
                    <p className="font-medium text-navy-900">{n.title}</p>
                    <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-navy-900/5">
            <h2 className="font-semibold text-navy-900">
              School Bill — {nextTerm ? nextTerm.name : "Next Term"}
            </h2>
            {!nextTerm ? (
              <p className="mt-2 text-sm text-slate-400">No further term has been set up yet.</p>
            ) : !nextInvoice || !nextBillSummary ? (
              <p className="mt-2 text-sm text-slate-400">Not yet generated — check back soon.</p>
            ) : (
              <div className="mt-3 flex items-center justify-between text-sm">
                <p className="text-slate-600">
                  Total {formatNaira(nextBillSummary.total)} · Outstanding{" "}
                  <span className="font-semibold text-crimson-600">{formatNaira(nextBillSummary.outstanding)}</span>
                </p>
                <Link href={`/results/view/bill`} className="rounded-full bg-gold-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-gold-400">
                  View / Print Bill
                </Link>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-navy-900/5">
            <h2 className="font-semibold text-navy-900">Payment History — {term?.name}</h2>
            {!concludedPayments || concludedPayments.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">No payments recorded for this term.</p>
            ) : (
              <ul className="mt-3 divide-y divide-navy-900/5 text-sm">
                {concludedPayments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-2">
                    <span className="text-slate-600">
                      {formatNaira(Number(p.amount))} · {new Date(p.created_at).toLocaleDateString()}
                    </span>
                    <Link href={`/dashboard/receipts/${p.id}`} className="text-xs font-semibold text-navy-700 hover:underline">
                      View Receipt
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form action={endResultsSession} className="pt-4 text-center">
            <button className="text-xs font-semibold text-slate-400 hover:text-slate-600">
              Done — exit results access
            </button>
          </form>
        </Container>
      </main>
      <Footer settings={settings} />
    </>
  );
}

function Card({
  title,
  description,
  href,
  linkLabel,
}: {
  title: string;
  description: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-navy-900/5">
      <div>
        <h2 className="font-semibold text-navy-900">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <Link href={href} className="shrink-0 rounded-full bg-gold-500 px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-gold-400">
        {linkLabel}
      </Link>
    </div>
  );
}
