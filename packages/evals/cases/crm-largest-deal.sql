-- every lead
SELECT max(amount) FROM leads;
-- won leads only
SELECT max(amount) FROM leads WHERE stage = 'won';
