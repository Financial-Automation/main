# Step 8 Payroll Migration
Migrated `payrollRoutes.js` → `src/modules/payroll/payroll.routes.js` + shim; `payroll_engine.py` computes `grossSalary`, `totalDeductions`, `netSalary` using `Decimal`.