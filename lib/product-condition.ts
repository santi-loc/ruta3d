export type ProductConditionFilter = "new" | "all" | "used";

export const productConditionOptions: { value: ProductConditionFilter; label: string }[] = [
  { value: "new", label: "Solo nuevo" },
  { value: "all", label: "Nuevo y usado" },
  { value: "used", label: "Solo usado" },
];

export function isUsedProduct(name: string) {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /\b(usad[oa]s?|reacondicionad[oa]s?|refurbished|segunda mano|de exposicion|de exhibicion|seminuev[oa]s?)\b/.test(normalized);
}
