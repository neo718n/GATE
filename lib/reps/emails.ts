import "server-only";
import type { RepPayment, Representative } from "@/lib/db/schema";
import { DEFAULT_FROM, resend } from "@/lib/email";
import { MAIN_URL, PARTNERS_URL } from "@/lib/portal-urls";
import { CONTACT } from "@/lib/site";
import { renderInvoice } from "./invoice-pdf";
import { money } from "./pricing";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const layout = (title: string, body: string, button?: { href: string; label: string }) =>
  `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:40px 32px;background:#FAF7F0;border-radius:24px">
    <p style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.28em;color:#C9993A;margin:0 0 24px">G.A.T.E. Partners</p>
    <h1 style="font-size:28px;font-weight:500;color:#0B1F3A;margin:0 0 10px;font-family:Georgia,serif">${title}</h1>
    <div style="font-size:14px;color:#3A4A62;line-height:1.7">${body}</div>
    ${button ? `<p style="margin:28px 0 0"><a href="${button.href}" style="display:inline-block;background:#0B1F3A;color:#FAF7F0;text-decoration:none;font-size:14px;font-weight:600;padding:13px 26px;border-radius:999px">${button.label}</a></p>` : ""}
  </div>`;

async function send(to: string, subject: string, html: string, replyTo?: string) {
  const { error } = await resend.emails.send({ from: DEFAULT_FROM, to, subject, html, ...(replyTo ? { replyTo } : {}) });
  if (error) throw new Error(error.message);
}

/** Tells the team that a representative is waiting for approval. */
export async function notifyNewRepresentative(rep: Representative) {
  const rows = [
    ["Name", rep.name],
    ["Email", rep.email],
    ["Phone", rep.phone],
    ["Country", rep.country],
    ["Organization", rep.organization],
  ].filter((r): r is [string, string] => !!r[1]);
  await send(
    CONTACT.email.display,
    `New representative request — ${rep.name}`,
    layout("New representative request", rows.map(([k, v]) => `<strong>${k}:</strong> ${esc(v)}`).join("<br>"), {
      href: `${MAIN_URL}/admin/representatives`,
      label: "Review the request",
    }),
    rep.email,
  );
}

/** Result of the review. Sent in English and Russian: the language isn't stored. */
export async function sendReviewResult(rep: Representative, accepted: boolean) {
  const hello = esc(rep.name);
  if (accepted) {
    return send(
      rep.email,
      "Your G.A.T.E. representative account is approved",
      layout(
        `Welcome, ${hello}`,
        `Your account is approved. You can now sign in with your email and password.<br><br>Ваш аккаунт подтверждён. Войдите в кабинет с вашей почтой и паролем.`,
        { href: PARTNERS_URL, label: "Sign in · Войти" },
      ),
    );
  }
  return send(
    rep.email,
    "Your G.A.T.E. representative request",
    layout(
      `Hello, ${hello}`,
      `Thank you for your interest. We can't approve your representative request at this time. If you have questions, write to ${CONTACT.email.display}.<br><br>Спасибо за интерес к G.A.T.E. Сейчас мы не можем подтвердить вашу заявку. Если есть вопросы, напишите на ${CONTACT.email.display}.`,
    ),
  );
}

/** The EdSquare invoice as a PDF: to be paid by bank transfer, or already paid. */
export async function sendInvoice(payment: RepPayment, to: string) {
  const paid = payment.status === "paid";
  const amount = money(payment.amountCents);
  const due = payment.invoice?.bank?.dueOn;
  const body = paid
    ? `We have received your payment of <strong>${amount}</strong>. The invoice is attached.<br><br>Мы получили вашу оплату: <strong>${amount}</strong>. Счёт приложен к письму.`
    : `The invoice for <strong>${amount}</strong> is attached, with the bank details for your transfer. Please quote the invoice number, and make sure the money arrives by ${due}.<br><br>К письму приложен счёт на <strong>${amount}</strong> с реквизитами для банковского перевода. Укажите в переводе номер счёта. Деньги должны поступить до ${due}.`;
  const { error } = await resend.emails.send({
    from: DEFAULT_FROM,
    to,
    replyTo: CONTACT.email.display,
    subject: `${paid ? "Payment received" : "Invoice for bank transfer"}, ${payment.invoiceNumber}`,
    html: layout(paid ? "Payment received" : "Your invoice", body),
    attachments: [{ filename: `${payment.invoiceNumber}.pdf`, content: (await renderInvoice(payment)).toString("base64") }],
  });
  if (error) throw new Error(error.message);
}
