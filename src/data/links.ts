import type { Entity } from "@/db/schema";

/** The page where a record lives. */
export function entityHref(entity: Entity | null, id: number | null, contractorId?: number | null): string | null {
  if (!entity) return null;
  return ({ rental: `/rentals?id=${id}`, contractor: `/contractors/${id}`, invoice: id ? `/bills/${id}` : contractorId ? `/contractors/${contractorId}` : "/service-charges", stock: `/inventory?id=${id}`, backload: `/backload/${id}`, ago: "/ago", file: `/files/${id}`, user: "/team", settings: "/settings", import: `/import/${id}/done`,
    share: "/rentals", equipment: `/equipment?id=${id}`, quote: `/quotes?id=${id}`, ticket: `/tickets?id=${id}`, request: `/requests?id=${id}`, budget: `/budgets?id=${id}` } satisfies Record<Entity, string>)[entity];
}
export const fileHref = (f: { entity: Entity | null; entityId: number | null; contractorId: number | null }) => entityHref(f.entity, f.entityId, f.contractorId);
