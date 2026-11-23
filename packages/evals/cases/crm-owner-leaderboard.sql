-- with the group of leads that have no owner
SELECT owner, sum(amount), count(*) FROM leads WHERE stage = 'won' GROUP BY owner;
-- without it
SELECT owner, sum(amount), count(*) FROM leads WHERE stage = 'won' AND owner IS NOT NULL GROUP BY owner;
