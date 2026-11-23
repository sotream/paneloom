SELECT l.name, sum(i.quantity) FROM productinventory i JOIN location l ON l.locationid = i.locationid GROUP BY l.name;
