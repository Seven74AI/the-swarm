/**
 * Who starves first (Story 9.24, FR69): the mess hall's three orders and
 * their labels. `as_they_come` is Story 9.16's order (by the counts of the
 * eaters whose death helps) and every colony's default.
 */
export const STARVE_ORDERS = ['as_they_come', 'soldiers_first', 'workers_first'] as const;
export type StarveOrder = (typeof STARVE_ORDERS)[number];

export const STARVE_ORDER_LABELS: Readonly<Record<StarveOrder, string>> = {
  as_they_come: 'AS THEY COME',
  soldiers_first: 'SOLDIERS FIRST',
  workers_first: 'WORKERS FIRST',
};
