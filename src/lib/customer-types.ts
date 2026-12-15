/** Tipos compartidos de la ficha de cliente (cliente + servidor) */

export type FichaCustomer = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  zip: string | null;
  cuit: string | null;
  iva_cond: number | null;
  created_at: string;
};

export type FichaOrder = {
  id: number;
  status: string;
  total: number;
  items_count: number;
  payment_method: string | null;
  delivery_method: string | null;
  created_at: string;
  first_item: string | null;
  paid: number;
};

export type FichaNote = { id: number; body: string; created_at: string };

export type FichaCredit = {
  id: number;
  order_id: number | null;
  number: string;
  amount: number;
  reason: string | null;
  created_at: string;
  cae: string | null;
};

export type FichaDelivery = {
  id: number;
  order_id: number | null;
  number: string;
  description: string | null;
  status: string;
  created_at: string;
  amount: number | null;
  invoice_id: number | null;
};

export type FichaInvoice = {
  id: number;
  number: string;
  total: number;
  created_at: string;
  estado: string;
  cae: string | null;
  cae_vto: string | null;
  cbte_tipo: number | null;
  cbte_nro: number | null;
  pto_vta: number | null;
  anulada_por: number | null;
  items: { remito_number: string | null; description: string | null; amount: number }[];
};

export type CustomerFichaData = {
  customer: FichaCustomer;
  orders: FichaOrder[];
  notes: FichaNote[];
  credits: FichaCredit[];
  deliveries: FichaDelivery[];
  invoices: FichaInvoice[];
};

export type FichaResult = { ok: true; data: CustomerFichaData } | { ok: false; error: string };
