"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { can, loadPanelUser } from "@/lib/panel";
import { getDb } from "@/lib/db";

export type ExpenseActionResult = { ok: boolean; error?: string };
export type ExpenseStatus = "pendiente" | "aprobado" | "rechazado" | "reintegrado";

async function expenseActor() {
  const session = await getSession();
  if (!session) return null;
  const user = await loadPanelUser(session);
  return user && can(user, "gastos") ? user : null;
}

export async function createExpenseReportAction(formData: FormData): Promise<ExpenseActionResult> {
  const user = await expenseActor();
  if (!user) return { ok: false, error: "No tenés habilitada la función de rendición de gastos." };

  const expenseDate = String(formData.get("expense_date") ?? "").trim();
  const concept = String(formData.get("concept") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const amount = Number(String(formData.get("amount") ?? "").replace(",", "."));
  const paymentMethod = String(formData.get("payment_method") ?? "").trim();
  const vendorName = String(formData.get("vendor_name") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();
  const fiscalType = String(formData.get("fiscal_type") ?? "").trim();
  const fiscalNumber = String(formData.get("fiscal_number") ?? "").trim();
  const vendorCuit = String(formData.get("vendor_cuit") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) return { ok: false, error: "Indicá una fecha válida." };
  if (concept.length < 3 || concept.length > 180) return { ok: false, error: "El concepto debe tener entre 3 y 180 caracteres." };
  if (!category || category.length > 80) return { ok: false, error: "Elegí una categoría." };
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999999999) return { ok: false, error: "Ingresá un monto válido mayor que cero." };
  if (!paymentMethod || paymentMethod.length > 50) return { ok: false, error: "Elegí el medio de pago." };
  if (vendorCuit && !/^[0-9\-]{8,15}$/.test(vendorCuit)) return { ok: false, error: "Revisá el CUIT del proveedor." };
  if (notes.length > 1500) return { ok: false, error: "Las observaciones no pueden superar 1.500 caracteres." };

  // v45: planilla de la factura (detalle de ítems + cuadre) que arma el cliente.
  const invoiceJsonRaw = String(formData.get("invoice_json") ?? "").trim();
  let invoiceJson: string | null = null;
  if (invoiceJsonRaw && invoiceJsonRaw !== "null") {
    if (invoiceJsonRaw.length > 20000) return { ok: false, error: "El detalle de la factura es demasiado largo." };
    try {
      const parsed = JSON.parse(invoiceJsonRaw) as { version?: number };
      if (!parsed || parsed.version !== 1) return { ok: false, error: "No pudimos leer el detalle de la factura." };
      invoiceJson = invoiceJsonRaw;
    } catch {
      return { ok: false, error: "No pudimos leer el detalle de la factura." };
    }
  }

  let receiptName: string | null = null;
  let receiptMime: string | null = null;
  let receiptData: string | null = null;
  const file = formData.get("receipt");
  if (file instanceof File && file.size > 0) {
    const allowed = new Set(["application/pdf", "image/jpeg", "image/png"]);
    if (!allowed.has(file.type)) return { ok: false, error: "El comprobante debe ser PDF, JPG o PNG." };
    if (file.size > 600 * 1024) return { ok: false, error: "El comprobante no puede superar 600 KB." };
    receiptName = file.name.replace(/[^\p{L}\p{N}._() -]/gu, "_").slice(0, 120) || "comprobante";
    receiptMime = file.type;
    receiptData = Buffer.from(await file.arrayBuffer()).toString("base64");
  }

  const db = await getDb();
  await db.run(
    `INSERT INTO expense_reports
      (user_id, expense_date, concept, category, amount, payment_method, vendor_name, area,
       fiscal_type, fiscal_number, vendor_cuit, notes, receipt_name, receipt_mime, receipt_data, invoice_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    user.uid, expenseDate, concept, category, amount, paymentMethod,
    vendorName || null, area || null, fiscalType || null, fiscalNumber || null,
    vendorCuit || null, notes || null, receiptName, receiptMime, receiptData, invoiceJson
  );
  revalidatePath("/admin/gastos");
  return { ok: true };
}

export async function updateExpenseStatusAction(formData: FormData): Promise<ExpenseActionResult> {
  const user = await expenseActor();
  if (!user || !user.owner) return { ok: false, error: "Solo el dueño puede gestionar el estado de las rendiciones." };

  const id = Number(formData.get("id"));
  const nextStatus = String(formData.get("status") ?? "") as ExpenseStatus;
  const adminNote = String(formData.get("admin_note") ?? "").trim();
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Rendición inválida." };
  if (!["aprobado", "rechazado", "reintegrado"].includes(nextStatus)) return { ok: false, error: "Estado inválido." };
  if (adminNote.length > 1000) return { ok: false, error: "La nota no puede superar 1.000 caracteres." };

  const db = await getDb();
  const current = await db.get<{ status: ExpenseStatus }>("SELECT status FROM expense_reports WHERE id = ?", id);
  if (!current) return { ok: false, error: "No encontramos esa rendición." };
  const allowed = current.status === "pendiente"
    ? nextStatus === "aprobado" || nextStatus === "rechazado"
    : current.status === "aprobado" && nextStatus === "reintegrado";
  if (!allowed) return { ok: false, error: "Ese cambio de estado no está permitido." };

  if (nextStatus === "reintegrado") {
    await db.run(
      "UPDATE expense_reports SET status = ?, admin_note = COALESCE(?, admin_note), reimbursed_at = datetime('now') WHERE id = ?",
      nextStatus, adminNote || null, id
    );
  } else {
    await db.run(
      "UPDATE expense_reports SET status = ?, admin_note = COALESCE(?, admin_note), reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?",
      nextStatus, adminNote || null, user.uid, id
    );
  }
  revalidatePath("/admin/gastos");
  return { ok: true };
}
