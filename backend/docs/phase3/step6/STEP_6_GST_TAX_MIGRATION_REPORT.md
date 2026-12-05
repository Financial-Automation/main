# Step 6 GST & Tax Migration Report

`gst_engine.py` computes Output GST (CGST/SGST/IGST), Input Tax Credit (ITC), and `netGstPayable = max(totalOutputGst - totalInputGst, 0)` with `Decimal` precision.
