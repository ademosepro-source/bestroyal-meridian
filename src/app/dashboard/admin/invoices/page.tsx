import Link from "next/link";
import { FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui/empty-state";
import { formatNaira, invoiceTotal, outstandingBalance } from "@/lib/finance/invoices";
import { generateInvoicesWithSelections, sendFeeReminders } from "@/app/dashboard/admin/invoices/actions";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ class_id?: string; term_id?: string }>;
}) {
  const { class_id, term_id } = await searchParams;
  const supabase = await createClient();

  const [{ data: invoices }, { data: classes }, { data: terms }] = await Promise.all([
    supabase.from("invoices").select("id, invoice_number, student_id, class_id, term_id, created_at").order("created_at", { ascending: false }),
    supabase.from("classes").select("id, name").order("order_index"),
    supabase.from("terms").select("id, name, is_current").order("start_date", { ascending: false }),
  ]);

  const invoiceIds = (invoices ?? []).map((i) => i.id);
  const studentIds = [...new Set((invoices ?? []).map((i) => i.student_id))];

  const [{ data: items }, { data: payments }, { data: students }] = await Promise.all([
    invoiceIds.length ? supabase.from("invoice_items").select("invoice_id, amount").in("invoice_id", invoiceIds) : { data: [] },
    invoiceIds.length ? supabase.from("payments").select("invoice_id, amount, status").in("invoice_id", invoiceIds) : { data: [] },
    studentIds.length ? supabase.from("students").select("id, first_name, surname, admission_number").in("id", studentIds) : { data: [] },
  ]);

  const classNameById = new Map((classes ?? []).map((c) => [c.id, c.name]));
  const termNameById = new Map((terms ?? []).map((t) => [t.id, t.name]));
  const studentById = new Map((students ?? []).map((s) => [s.id, s]));
  const currentTerm = (terms ?? []).find((t) => t.is_current);

  let preview: {
    students: { id: string; first_name: string; surname: string; is_new_student: boolean; alreadyInvoiced: boolean }[];
    mandatoryNames: string[];
    optionalCategories: { id: string; name: string; amount: number }[];
  } | null = null;

  if (class_id && term_id) {
    const [{ data: classStudents }, { data: structures }, { data: existingInvoices }] = await Promise.all([
      supabase.from("students").select("id, first_name, surname, is_new_student").eq("class_id", class_id).eq("status", "active").order("surname"),
      supabase.from("fee_structures").select("fee_category_id, amount").eq("class_id", class_id).eq("term_id", term_id),
      supabase.from("invoices").select("student_id").eq("class_id", class_id).eq("term_id", term_id),
    ]);

    const categoryIds = [...new Set((structures ?? []).map((s) => s.fee_category_id))];
    const { data: previewCategories } = categoryIds.length
      ? await supabase.from("fee_categories").select("id, name, applies_to").in("id", categoryIds)
      : { data: [] };

    const amountByCategory = new Map((structures ?? []).map((s) => [s.fee_category_id, Number(s.amount)]));
    const invoicedStudentIds = new Set((existingInvoices ?? []).map((i) => i.student_id));

    preview = {
      students: (classStudents ?? []).map((s) => ({
        ...s,
        alreadyInvoiced: invoicedStudentIds.has(s.id),
      })),
      mandatoryNames: (previewCategories ?? []).filter((c) => c.applies_to !== "new_students_only").map((c) => c.name),
      optionalCategories: (previewCategories ?? [])
        .filter((c) => c.applies_to === "new_students_only")
        .map((c) => ({ id: c.id, name: c.name, amount: amountByCategory.get(c.id) ?? 0 })),
    };
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-navy-900">
          Invoices
        </h1>
        <p className="mt-1 text-sm text-slate-500">Generate termly invoices from the fee structure, then track balances.</p>
      </div>

      <form action="/dashboard/admin/invoices" className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-900/5">
        <select name="class_id" required defaultValue={class_id ?? ""} className="rounded-lg border border-navy-900/15 px-3 py-2 text-sm">
          <option value="">Select class</option>
          {(classes ?? []).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select name="term_id" required defaultValue={term_id ?? currentTerm?.id} className="rounded-lg border border-navy-900/15 px-3 py-2 text-sm">
          <option value="">Select term</option>
          {(terms ?? []).map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <button className="rounded-lg border border-navy-900/15 px-4 py-2 text-sm font-semibold text-navy-800 hover:bg-navy-50">
          Review &amp; Generate Invoices
        </button>
      </form>

      {preview && (
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-navy-900/5">
          <p className="text-sm text-slate-500">
            {classNameById.get(class_id!)} · {termNameById.get(term_id!)}
          </p>
          {preview.mandatoryNames.length > 0 && (
            <p className="mt-1 text-xs text-slate-500">
              Every student below is also billed for: <span className="font-medium text-navy-700">{preview.mandatoryNames.join(", ")}</span>
            </p>
          )}

          {preview.students.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">No active students in this class.</p>
          ) : (
            <form action={generateInvoicesWithSelections.bind(null, class_id!, term_id!)} className="mt-4">
              {preview.optionalCategories.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Student</th>
                        {preview.optionalCategories.map((c) => (
                          <th key={c.id} className="py-2 pr-3 text-center">
                            {c.name}
                            <br />
                            <span className="font-normal normal-case text-slate-400">₦{c.amount.toLocaleString()}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-navy-900/5">
                      {preview.students.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 pr-3">
                            {s.first_name} {s.surname}
                            {s.is_new_student && (
                              <span className="ml-2 rounded-full bg-gold-100 px-2 py-0.5 text-[10px] font-semibold text-gold-700">New</span>
                            )}
                            {s.alreadyInvoiced && (
                              <span className="ml-2 rounded-full bg-navy-50 px-2 py-0.5 text-[10px] font-semibold text-navy-500">Already invoiced</span>
                            )}
                          </td>
                          {preview.optionalCategories.map((c) => (
                            <td key={c.id} className="py-2 pr-3 text-center">
                              <input
                                type="checkbox"
                                name={`opt_${s.id}_${c.id}`}
                                defaultChecked={s.is_new_student}
                                disabled={s.alreadyInvoiced}
                                className="h-4 w-4 rounded border-navy-900/25"
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <ul className="divide-y divide-navy-900/5 text-sm">
                  {preview.students.map((s) => (
                    <li key={s.id} className="flex items-center justify-between py-1.5">
                      <span>{s.first_name} {s.surname}</span>
                      {s.alreadyInvoiced && <span className="text-xs text-slate-400">Already invoiced</span>}
                    </li>
                  ))}
                </ul>
              )}

              <button className="mt-4 rounded-lg bg-gold-500 px-4 py-2 text-sm font-semibold text-navy-950 hover:bg-gold-400">
                Generate Invoices for Class
              </button>
            </form>
          )}
        </div>
      )}

      <form action={async (formData: FormData) => {
        "use server";
        await sendFeeReminders(String(formData.get("term_id")));
      }} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-900/5">
        <select name="term_id" required defaultValue={currentTerm?.id} className="rounded-lg border border-navy-900/15 px-3 py-2 text-sm">
          <option value="">Select term</option>
          {(terms ?? []).map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <button className="rounded-lg border border-navy-900/15 px-4 py-2 text-sm font-semibold text-navy-800 hover:bg-navy-50">
          Send Fee Reminders for Term
        </button>
        <span className="text-xs text-slate-400">Notifies every parent with an outstanding balance for that term.</span>
      </form>

      {!invoices || invoices.length === 0 ? (
        <EmptyState icon={FileText} title="No invoices yet" description="Generate invoices for a class and term above — one is created per active student from the fee structure." />
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-navy-900/5">
          <table className="w-full text-sm">
            <thead className="bg-navy-50/60 text-left text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Invoice</th>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Class / Term</th>
                <th className="px-5 py-3 text-right">Total</th>
                <th className="px-5 py-3 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-900/5">
              {invoices.map((inv) => {
                const invItems = (items ?? []).filter((i) => i.invoice_id === inv.id);
                const invPayments = (payments ?? []).filter((p) => p.invoice_id === inv.id);
                const total = invoiceTotal(invItems);
                const outstanding = outstandingBalance(invItems, invPayments);
                const student = studentById.get(inv.student_id);
                return (
                  <tr key={inv.id} className="hover:bg-navy-50/40">
                    <td className="px-5 py-3 font-medium text-navy-900">
                      <Link href={`/dashboard/admin/invoices/${inv.id}`}>{inv.invoice_number}</Link>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{student?.first_name} {student?.surname}</td>
                    <td className="px-5 py-3 text-slate-600">{classNameById.get(inv.class_id)} · {termNameById.get(inv.term_id)}</td>
                    <td className="px-5 py-3 text-right text-slate-600">{formatNaira(total)}</td>
                    <td className="px-5 py-3 text-right font-semibold">
                      <span className={outstanding > 0 ? "text-crimson-600" : "text-emerald-600"}>{formatNaira(outstanding)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
