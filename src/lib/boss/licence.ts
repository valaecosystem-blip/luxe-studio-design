import { addYears } from "date-fns";

import { dayKey, nowIso, uid } from "./fmt";
import type { Licence, LicenceKind, Subscription } from "./types";

export const LICENCE_KINDS: { id: LicenceKind; name: string }[] = [
  { id: "franchise", name: "Franchise" },
  { id: "reseller", name: "Reseller" },
  { id: "influencer", name: "Influencer" },
  { id: "other", name: "Other" },
];

// No 0, O, 1 or I, so a key read out loud can't be mistaken.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newKey() {
  const c = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => LETTERS[n % 32]).join("");
  return `SV-${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}-${c.slice(12)}`;
}

/** late: the key still works, but the subscription behind it hasn't been paid in time. */
export function licenceState(
  l: Pick<Licence, "suspended" | "expires" | "subscriptionId">,
  subscriptions: Pick<Subscription, "id" | "next" | "active">[],
  today: string,
): "active" | "late" | "suspended" | "expired" {
  if (l.suspended) return "suspended";
  if (l.expires && l.expires < today) return "expired";
  const sub = subscriptions.find((s) => s.id === l.subscriptionId);
  return sub?.active && sub.next < today ? "late" : "active";
}

export function newLicence(part: Pick<Licence, "holder" | "kind"> & Partial<Licence>): Licence {
  return {
    id: uid(),
    key: newKey(),
    subscriptionId: "",
    issued: dayKey(new Date()),
    expires: dayKey(addYears(new Date(), 1)),
    suspended: false,
    log: [{ at: nowIso(), text: "Key created" }],
    ...part,
  };
}

export const exampleLicences = (): Licence[] => [
  newLicence({ holder: "Example Franchise", kind: "franchise", example: true }),
  newLicence({ holder: "Example Reseller", kind: "reseller", suspended: true, example: true }),
];
