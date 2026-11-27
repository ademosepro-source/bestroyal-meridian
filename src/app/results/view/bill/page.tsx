import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getResultsSession } from "@/lib/auth/results-session";
import { formatNaira, invoiceTotal, amountPaid, outstandingBalance } from "@/lib/finance/invoices";
import { PrintButton } from "@/components/dashboard/print-button";

export default async function ResultsBillPage() {
  const session = await getResultsSession();
  if (!session) redirect("/results");

  const admin = createAdminClient();
  const { studentId, termId } = session;

  const { data: allTerms } = await admin.from("terms").select("id, name").order("start_date");
  const index = (allTerms ?? []).findIndex((t) => t.id === termId);
  const nextTerm = index >= 0 ? (allTerms ?? [])[index + 1] : null;
  if (!nextTerm) notFound();

  const [{ data: student }, { data: invoice }, { data: settings }] = await Promise.all([
    admin.from("students").select("first_name, surname, admission_number, class_id").eq("id", studentId).single(),
    admin.from("invoices").select("*").eq("student_id", studentId).eq("term_id", nextTerm.id).maybeSingle(),
    admin.from("school_settings").select("*").maybeSingle(),
  ]);

  if (!invoice) notFound();

  const [{ data: items }, { data: payments }, { data: classRow }] = await Promise.all([
    admin.from("invoice_items").select("*").eq("invoice_id", invoice.id),
    admin.from("payments").select("*").eq("invoice_id", invoice.id).eq("status", "successful"),
    student?.class_id ? admin.from("classes").select("name").eq("id", student.class_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const total = invoiceTotal(items ?? []);
  const paid = amountPaid(payments ?? []);
  const outstanding = outstandingBalance(items ?? [], payments ?? []);

  return (
    <div className="mx-auto max-w-xl bg-white p-10 shadow-sm ring-1 ring-navy-900/5 print:shadow-none print:ring-0">
      <div className="mb-6 flex justify-end print:hidden">
        <PrintButton />
      </div>

      <header className="flex items-center gap-4 border-b-2 border-navy-900 pb-4">
        <Image src="/images/brand/school-logo.png" alt="School crest" width={56} height={56} className="h-14 w-14 object-contain" />
        <div>
          <p className="font-[family-name:var(--font-display)] text-lg font-bold text-navy-900">
            {settings?.school_name ?? "BestRoyal Meridian Nursery & Primary School"}
          </p>
          <p className="text-xs uppercase tracking-wider text-gold-700">School Fees Invoice — {nextTerm.name}</p>
        </div>
      </header>

      <dl className="mt-6 space-y-2 text-sm">
        <div className="flex justify-between"><dt className="text-slate-500">Invoice No.</dt><dd className="font-semibold text-navy-900">{invoice.invoice_number}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">Student</dt><dd>{student?.first_name} {student?.surname} ({student?.admission_number})</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">Class</dt><dd>{classRow?.name ?? "—"}</dd></div>
      </dl>

      <table className="mt-6 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-navy-900 text-left">
            <th className="py-2">Item</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {(items ?? []).map((item) => (
            <tr key={item.id} className="border-b border-navy-900/10">
              <td className="py-2">{item.description}</td>
              <td className="py-2 text-right">{formatNaira(Number(item.amount))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-6 space-y-1 border-t-2 border-navy-900 pt-4 text-right text-sm">
        <p>Total: <span className="font-semibold text-navy-900">{formatNaira(total)}</span></p>
        <p>Paid: <span className="font-semibold text-emerald-600">{formatNaira(paid)}</span></p>
        <p className="text-base">Outstanding: <span className="font-bold text-crimson-600">{formatNaira(outstanding)}</span></p>
      </div>

      <p className="mt-8 text-center text-xs text-slate-400">
        Please settle this balance at the school office or by bank transfer before the term resumes.
      </p>
    </div>
  );
}
