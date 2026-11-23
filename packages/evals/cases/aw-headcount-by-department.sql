SELECT d.name, count(*) FROM employeedepartmenthistory h JOIN department d ON d.departmentid = h.departmentid WHERE h.enddate IS NULL GROUP BY d.name;
-- by id and name
SELECT d.departmentid, d.name, count(*) FROM employeedepartmenthistory h JOIN department d ON d.departmentid = h.departmentid WHERE h.enddate IS NULL GROUP BY d.departmentid, d.name;
