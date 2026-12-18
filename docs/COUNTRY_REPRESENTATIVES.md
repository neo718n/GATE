# Country representatives

Portal on `partners.*` (route `/rep`). Representatives register their own students,
accompanying parents and teachers, and pay for them by card or bank transfer.

## Access

1. `/register`: name, email, phone, country, password. A 6-digit code sent by email proves the address; nothing is stored before that.
2. The request is `pending`. An admin accepts or rejects it in **Admin → Representatives**; the representative is told by email.
3. Only `approved` and active representatives can sign in. Ten wrong passwords lock the account for 15 minutes. Resetting a password signs out every device.

Representatives added before this flow, or by an admin, are `approved` and have no password. They set one with "Forgot your password, or never set one?".

## Prices

`lib/reps/pricing.ts` is the only place with prices.

| Person | Price |
| --- | --- |
| Student | $900 |
| Accompanying parent | $850 |
| Teacher | $900, one free for every 10 **paid** students |

Free places are worked out from the number of paid students, not stored. Students in the same checkout count. A teacher paid for before the free place was earned shows as "Refund due" in admin.

## Payments

- The representative ticks people on `/payments`, or sends a student's payment link (`apply.*/pay/<token>`). The link covers the student and any unpaid accompanying parents of that student.
- A person can be in one open Stripe checkout only. Starting a new one closes the old one.
- The webhook (`metadata.kind = "rep_payment"`) and the return page both record the payment; repeating it is harmless.
- If someone is paid for twice, the second payment is kept and marked "Refund needed" in admin. Refunds are made by hand in Stripe.
- The payer covers Stripe's card fee, shown as "Card processing fee" before paying, on Stripe and on the invoice. The rate is read from our latest Stripe charge on a card from outside Hong Kong (`lib/reps/card-fee.ts`), so it changes by itself when Stripe's pricing or our payout currency does. Bank transfers have no such fee. People who apply without a representative also pay the fee on top of the published price.

## Invoices and bank transfers

Invoices are issued by EdSquare Limited (`lib/reps/invoice.ts`, `components/invoices/edsquare-invoice-pdf.tsx`).

- Numbers are random and unique: `EDS-INV-` and 8 digits. The content is stored with the payment when it starts and never changes afterwards.
- **Card:** the invoice is issued when the payment succeeds, marked "Paid in full", and emailed to whoever paid. Families download theirs from the payment link, representatives from `/payments`.
- **Bank transfer (representatives only):** "Pay by bank transfer" issues an invoice with EdSquare's bank details. The people on it can't be paid for another way until it is paid or the representative cancels it.
- When the money arrives **in full**, an admin opens the representative's page, enters the date and bank reference and presses **Money received**. Everyone on the invoice becomes paid and the paid invoice is emailed. This also works for an invoice that was cancelled in the meantime.
- Representatives fill in their name and address once, before the first payment. Later changes apply to new invoices only.
- Invoices show our prices only. A representative's own markup isn't known to the system. A family never sees an invoice or amount paid by the representative.
- Transfers are offered until the edition's `paymentDueDate`, and only if `EDSQUARE_BANK_DETAILS` is set, as `Label: value | Label: value`. Keep the account out of the repository.
- People who apply and pay on the website without a representative get the same invoice, attached to their confirmation email and on the success page. For anyone who paid earlier it is issued when an admin opens it in **Admin → Applications**.

## Results

1. **Admin → Program Results → Download sheet** gives a CSV with every participant of the program.
2. Fill in `score`, `max_score`, `award` (gold, silver, bronze, honorable mention, participation) and one column per topic, written as `5 of 8`. Excel turns `5/8` into a date. `certificate_code` is optional and links to `/verify`.
3. Upload it. If any row is wrong, nothing is saved. Uploading again replaces a participant's result; rows without a score are left as they are.
4. **Publish results.** Until then representatives see nothing. Afterwards each sees only their own students, and new uploads appear at once. **Hide results** reverses it.

Only totals per topic are stored. Never put questions or answer keys in the sheet. The registration form tells families that the representative will see the result; students registered before that text was added have not seen it.

## Deployment

1. Apply `drizzle/0021_country_representatives.sql`, then `drizzle/0022_program_results.sql`, `drizzle/0023_rep_invoices.sql` and `drizzle/0024_application_invoices.sql`, **by hand, before** deploying: existing queries read the new columns. They only add; do not use `db:migrate` (production does not track every migration).
2. The informatics judge branch also has a migration `0021`. Renumber whichever is merged second.
3. Set `EDSQUARE_BANK_DETAILS` to offer bank transfers.
4. Stripe already needs `checkout.session.completed`. Add `checkout.session.async_payment_succeeded` if delayed payment methods are enabled.
