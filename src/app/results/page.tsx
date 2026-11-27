import type { Metadata } from "next";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { PageHeader } from "@/components/layout/page-header";
import { Container } from "@/components/ui/container";
import { verifyAccessCode } from "@/app/results/actions";
import { getSchoolSettings } from "@/lib/data/school-settings";

export const metadata: Metadata = { title: "Results Access" };

export default async function ResultsAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const settings = await getSchoolSettings();

  return (
    <>
      <Navbar />
      <main className="flex-1">
        <PageHeader
          eyebrow="End of Term"
          title="Results Access"
          description="Enter your child's admission number and the access code given to you by the school to view and print this term's report card, newsletter, next term's bill and payment history."
        />
        <Container className="max-w-md py-16">
          <form action={verifyAccessCode} className="space-y-5 rounded-2xl bg-white p-8 shadow-sm ring-1 ring-navy-900/5">
            {error && (
              <p className="rounded-lg bg-crimson-500/10 px-4 py-2.5 text-sm text-crimson-600">{error}</p>
            )}
            <div>
              <label htmlFor="admission_number" className="block text-sm font-medium text-navy-800">
                Admission Number
              </label>
              <input
                id="admission_number"
                name="admission_number"
                required
                placeholder="e.g. BRM-2026-0001"
                className="mt-1.5 w-full rounded-lg border border-navy-900/15 px-3.5 py-2.5 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-500/20"
              />
            </div>
            <div>
              <label htmlFor="code" className="block text-sm font-medium text-navy-800">
                Access Code
              </label>
              <input
                id="code"
                name="code"
                required
                placeholder="e.g. 7K9XQ-2MRYT"
                className="mt-1.5 w-full rounded-lg border border-navy-900/15 px-3.5 py-2.5 text-sm uppercase tracking-wider outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-500/20"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-gold-500 px-6 py-3 text-sm font-semibold text-navy-950 hover:bg-gold-400"
            >
              View Results
            </button>
            <p className="text-xs text-slate-400">
              Don&apos;t have a code? Ask your child&apos;s school for the access code issued when their
              report card was published, or contact the school office.
            </p>
          </form>
        </Container>
      </main>
      <Footer settings={settings} />
    </>
  );
}
