SELECT channel, count(DISTINCT ticket_no) FROM tickets GROUP BY channel;
