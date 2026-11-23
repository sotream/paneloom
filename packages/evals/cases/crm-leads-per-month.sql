SELECT date_trunc('month', created_at), count(*) FROM leads GROUP BY 1;
