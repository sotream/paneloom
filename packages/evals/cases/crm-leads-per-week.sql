SELECT date_trunc('week', created_at), count(*) FROM leads GROUP BY 1;
