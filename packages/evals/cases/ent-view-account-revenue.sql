SELECT a.segment, sum(i.amount) FROM crm_accounts a JOIN fin_invoices i ON i.account_id = a.id GROUP BY a.segment;
