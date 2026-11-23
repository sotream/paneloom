SELECT date_trunc('month', created_at), count(*) FROM leads WHERE source = 'referral' GROUP BY 1;
