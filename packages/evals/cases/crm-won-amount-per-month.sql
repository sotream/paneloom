-- by the month of closing
SELECT date_trunc('month', closed_at), sum(amount) FROM leads WHERE stage = 'won' GROUP BY 1;
-- by the month of creation
SELECT date_trunc('month', created_at), sum(amount) FROM leads WHERE stage = 'won' GROUP BY 1;
