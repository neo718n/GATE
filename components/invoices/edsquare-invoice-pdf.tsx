import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { InvoiceData } from "@/lib/reps/invoice";

// Invoice issued by EdSquare Limited, the company that operates G.A.T.E.
// Plain Hong Kong office layout: one font, black only. Hong Kong requires the
// registered name and liability status on every invoice (Cap. 622B).

Font.registerHyphenationCallback((word) => [word]);

const usd = (cents: number) => (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 });

const s = StyleSheet.create({
  page: { fontFamily: "Times-Roman", fontSize: 10.5, color: "#000", paddingTop: 40, paddingBottom: 62, paddingHorizontal: 62 },
  // Not set on the page: an inherited line height makes react-pdf drop the page numbers.
  body: { fontSize: 10.5, lineHeight: 1.35 },
  bold: { fontFamily: "Times-Bold" },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 9, borderBottomWidth: 0.7, borderColor: "#000" },
  company: { textAlign: "right", fontSize: 9 },
  companyName: { fontFamily: "Times-Bold", fontSize: 13, lineHeight: 1.3 },
  title: { fontFamily: "Times-Bold", fontSize: 15, textAlign: "center", marginTop: 18, marginBottom: 14 },
  columns: { flexDirection: "row", justifyContent: "space-between", gap: 30 },
  pair: { flexDirection: "row" },
  row: { flexDirection: "row", paddingVertical: 4 },
  rule: { borderBottomWidth: 0.5, borderColor: "#000" },
  no: { width: 28 },
  what: { flex: 1, paddingRight: 14 },
  amount: { width: 88, textAlign: "right" },
  foot: { position: "absolute", bottom: 28, left: 62, right: 62, height: 14, fontSize: 8.5, textAlign: "center" },
});

function Pair({ label, value, width = 92 }: { label: string; value: string; width?: number }) {
  return (
    <View style={s.pair}>
      <Text style={{ width }}>{label}</Text>
      <Text style={{ flex: 1 }}>{value}</Text>
    </View>
  );
}

function Total({ label, cents, bold }: { label: string; cents: number; bold?: boolean }) {
  return (
    <View style={[s.row, { paddingVertical: 2 }, bold ? s.bold : {}]}>
      <Text style={{ flex: 1, textAlign: "right", paddingRight: 14 }}>{label}</Text>
      <Text style={s.amount}>{usd(cents)}</Text>
    </View>
  );
}

function Item({ no, item }: { no: number; item: InvoiceData["items"][number] }) {
  return (
    <View style={[s.row, { paddingVertical: 2.5 }]} wrap={false}>
      <Text style={s.no}>{no}</Text>
      <Text style={s.what}>
        {item.description}
        {item.detail ? ` (${item.detail})` : ""}
      </Text>
      <Text style={s.amount}>{usd(item.amountCents)}</Text>
    </View>
  );
}

export function EdSquareInvoicePDF({ data, logo }: { data: InvoiceData; logo: string }) {
  const total = data.items.reduce((n, i) => n + i.amountCents, 0);
  const { payment, bank } = data;
  return (
    <Document title={`Invoice ${data.number}`} author="EdSquare Limited" creator="EdSquare Limited" producer="EdSquare Limited">
      <Page size="A4" style={s.page}>
        <View style={s.body}>
          <View style={s.head}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <Image src={logo} style={{ height: 34 }} />
            <View style={s.company}>
              <Text style={s.companyName}>EDSQUARE LIMITED</Text>
              <Text>(Incorporated in Hong Kong with limited liability)</Text>
              <Text>901, 9/F, Edward Wong Tower, 910 Cheung Sha Wan Road,</Text>
              <Text>Cheung Sha Wan, Kowloon, Hong Kong</Text>
              <Text>Business Registration No. 70439984</Text>
              <Text>partnerships@gate-assessment.org</Text>
            </View>
          </View>

          <Text style={s.title}>{data.sample ? "INVOICE (SAMPLE, NOT VALID)" : "INVOICE"}</Text>

          <View style={s.columns}>
            <View style={{ flex: 1 }}>
              <Text style={s.bold}>Bill to</Text>
              <Text>{data.billTo.name}</Text>
              {data.billTo.lines.map((l) => (
                <Text key={l}>{l}</Text>
              ))}
            </View>
            <View style={{ width: 215 }}>
              <Pair label="Invoice No." value={data.number} />
              <Pair label="Invoice date" value={data.issuedOn} />
              {payment && <Pair label="Payment date" value={payment.paidOn} />}
              {!payment && bank && <Pair label="Due date" value={bank.dueOn} />}
              <Pair label="Currency" value="US dollars (US$)" />
              <Pair label="Status" value={payment ? "Paid in full" : "Awaiting payment"} />
            </View>
          </View>

          <Text style={{ marginTop: 16, marginBottom: 8 }}>
            <Text style={s.bold}>Re: </Text>
            {data.programme}
          </Text>

          <View style={[s.row, s.rule, s.bold, { borderTopWidth: 0.5 }]} fixed>
            <Text style={s.no}>No.</Text>
            <Text style={s.what}>Description</Text>
            <Text style={s.amount}>Amount (US$)</Text>
          </View>
          {data.items.slice(0, -1).map((item, i) => (
            <Item key={i} no={i + 1} item={item} />
          ))}
          {/* The last person stays with the totals, so they never stand alone on a page. */}
          <View wrap={false}>
            {data.items.slice(-1).map((item) => (
              <Item key="last" no={data.items.length} item={item} />
            ))}
            <View style={{ borderTopWidth: 0.5, borderColor: "#000", marginTop: 4, paddingTop: 5 }}>
              <Total label="Total" cents={total} bold />
              {payment && <Total label="Amount paid" cents={total} />}
              <Total label="Balance due" cents={payment ? 0 : total} bold />
            </View>
          </View>

          {payment && (
            <View style={{ marginTop: 14 }} wrap={false}>
              <Text style={s.bold}>Payment received</Text>
              <Pair label="Method" value={payment.method} width={110} />
              <Pair label="Payment reference" value={payment.reference} width={110} />
            </View>
          )}
          {!payment && bank && (
            <View style={{ marginTop: 14 }} wrap={false}>
              <Text style={s.bold}>Payment by bank transfer</Text>
              {bank.details.map(([k, v]) => (
                <Pair key={k} label={k} value={v} width={110} />
              ))}
              <Pair label="Payment reference" value={data.number} width={110} />
              <Text style={{ marginTop: 5 }}>
                Please quote the invoice number with your transfer. All bank charges are to be borne by the payer.
              </Text>
            </View>
          )}

          <Text style={{ marginTop: 16 }} wrap={false}>
            G.A.T.E. is an education programme operated by EdSquare Limited.
          </Text>
        </View>

        <Text style={s.foot} fixed render={({ pageNumber, totalPages }) => `Invoice No. ${data.number}, page ${pageNumber} of ${totalPages}`} />
      </Page>
    </Document>
  );
}
