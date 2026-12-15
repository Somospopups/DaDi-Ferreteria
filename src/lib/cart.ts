"use client";

export type CartItem = {
  productId: number;
  slug: string;
  name: string;
  price: number;
  unit: string;
  image: string | null;
  qty: number;
  storeName: string;
};

const KEY = "xcons_cart_v1";
export const CART_EVENT = "xcons:cart";

export function readCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCart(items: CartItem[]) {
  window.localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(CART_EVENT));
}

export function addToCart(item: Omit<CartItem, "qty">, qty = 1) {
  const items = readCart();
  const existing = items.find((i) => i.productId === item.productId);
  if (existing) existing.qty += qty;
  else items.push({ ...item, qty });
  writeCart(items);
}

export function updateQty(productId: number, qty: number) {
  let items = readCart();
  if (qty <= 0) items = items.filter((i) => i.productId !== productId);
  else items = items.map((i) => (i.productId === productId ? { ...i, qty } : i));
  writeCart(items);
}

export function removeFromCart(productId: number) {
  writeCart(readCart().filter((i) => i.productId !== productId));
}

export function clearCart() {
  writeCart([]);
}

export function cartCount(items: CartItem[]) {
  return items.reduce((acc, i) => acc + i.qty, 0);
}

export function cartSubtotal(items: CartItem[]) {
  return items.reduce((acc, i) => acc + i.price * i.qty, 0);
}
