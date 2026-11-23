-- by carrier code
SELECT c.carrier_code, count(*) FROM wh_shipments s JOIN wh_carriers c ON c.id = s.carrier_id GROUP BY c.carrier_code;
-- by carrier name
SELECT c.carrier_name, count(*) FROM wh_shipments s JOIN wh_carriers c ON c.id = s.carrier_id GROUP BY c.carrier_name;
