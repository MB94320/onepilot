import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeInvoicePaymentIntegrityError} from '../../src/lib/finance/invoicePaymentIntegrity.ts';

const draft={
 invoiceReference:'INV-2026-042',invoiceDate:'2026-10-01',invoiceDueDate:'2026-10-31',
 invoiced:100,collected:40,
};

test('a measured collection remains attributable to a measured invoice',()=>{
 assert.equal(financeInvoicePaymentIntegrityError(draft),null);
 assert.equal(financeInvoicePaymentIntegrityError({...draft,collected:120}),null,'overcollection stays in the reconciliation workflow');
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiceReference:' '}),'payment_invoice_reference');
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiced:''}),'payment_invoice_amount');
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiced:0}),'payment_invoice_amount');
});

test('partial invoice data without collection remains repairable and zero is not invented as a payment',()=>{
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiceReference:'',invoiced:null,collected:null}),null);
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiceReference:'',invoiced:null,collected:0}),null);
});

test('invoice dates are valid and the due date never precedes issuance',()=>{
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiceDate:'2026-02-30'},'2026-11-15'),'invoice_date_invalid');
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiceDueDate:'31/10/2026'},'2026-11-15'),'invoice_date_invalid');
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiceDate:'2026-11-16'},'2026-11-15'),'invoice_date_future');
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiceDate:'2026-11-15',invoiceDueDate:'2027-01-15'},'2026-11-15'),null);
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiceDueDate:'2026-09-30'},'2026-11-15'),'invoice_due_before_invoice');
 assert.equal(financeInvoicePaymentIntegrityError({...draft,invoiceDate:'',invoiceDueDate:''},'2026-11-15'),null);
 assert.equal(financeInvoicePaymentIntegrityError(draft,'invalid'),'invoice_date_invalid');
});

test('the active save blocks payment integrity gaps before authority and client mutation with bilingual guidance',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 const validation=page.indexOf('const paymentIntegrityError=paymentRelevant?financeInvoicePaymentIntegrityError');
 assert.ok(validation>page.indexOf('async function saveFinance'));
 assert.match(page,/const paymentRelevant=\['invoice_reference','invoice_date','invoice_due_date','invoiced_amount','collected_amount'\]\.some\(field=>Object\.hasOwn\(values,field\)\)/);
 assert.ok(validation<page.indexOf('setSaving(true)',validation));
 assert.ok(validation<page.indexOf('requestFinancePeriodCommand(orgId',validation));
 const save=page.slice(page.indexOf('async function saveFinance'),page.indexOf('async function saveExpense'));
 assert.doesNotMatch(save,/\.from\("project_financial_periods"\)|table\.update|table\.insert/);
 const fr=getFinanceCollectionsCopy('FR').errors.paymentIntegrity;
 const en=getFinanceCollectionsCopy('EN').errors.paymentIntegrity;
 assert.match(fr.payment_invoice_reference,/référence de la facture/);
 assert.match(en.payment_invoice_reference,/invoice reference/);
 assert.match(fr.invoice_due_before_invoice,/ne peut pas précéder/);
 assert.match(en.invoice_due_before_invoice,/cannot be earlier/);
 assert.match(fr.invoice_date_future,/ne peut pas être postérieure/);
 assert.match(en.invoice_date_future,/cannot be later/);
});
