import { addYears, parseISO } from "date-fns";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ago, day, dayKey, money, nowIso } from "@/lib/boss/fmt";
import { LICENCE_KINDS, licenceState, newLicence } from "@/lib/boss/licence";
import { useBoss } from "@/lib/boss/store";
import type { Licence, LicenceKind } from "@/lib/boss/types";

import {
  Choice,
  Empty,
  ExampleTag,
  FormDialog,
  Glass,
  Pill,
  Row,
  SureButton,
  type Field,
  type Tone,
} from "../kit";

const STATE: Record<ReturnType<typeof licenceState>, { name: string; tone: Tone }> = {
  active: { name: "Active", tone: "mint" },
  late: { name: "Payment late", tone: "lime" },
  suspended: { name: "Suspended", tone: "red" },
  expired: { name: "Expired", tone: "plain" },
};
const kindName = (k: LicenceKind) => LICENCE_KINDS.find((x) => x.id === k)?.name ?? "Other";

/** Keys for the accounts that earn for the Boss: franchises, resellers and influencers. */
export function Licences() {
  const { licences, subscriptions, currency, change } = useBoss();
  const [kind, setKind] = useState<LicenceKind | "all">("all");
  const [q, setQ] = useState("");
  const today = dayKey(new Date());

  const update = (l: Licence, text: string, fn: (x: Licence) => void, warn = false) =>
    change(
      "finance",
      `${text}: ${l.holder}`,
      (s) => {
        const x = s.licences.find((y) => y.id === l.id);
        if (!x) return;
        fn(x);
        x.log.unshift({ at: nowIso(), text });
      },
      warn ? "warn" : "info",
    );
  const fields = (l?: Licence): Field[] => [
    { name: "holder", label: "Who holds it", required: true, value: l?.holder ?? "" },
    {
      name: "kind",
      label: "Account type",
      type: "select",
      value: l?.kind ?? "franchise",
      options: LICENCE_KINDS.map((k) => ({ value: k.id, label: k.name })),
    },
    {
      name: "subscriptionId",
      label: "Paid by subscription",
      type: "select",
      value: subscriptions.some((s) => s.id === l?.subscriptionId)
        ? (l?.subscriptionId ?? "none")
        : "none",
      options: [
        { value: "none", label: "None" },
        ...subscriptions.map((s) => ({ value: s.id, label: `${s.client}, ${s.plan}` })),
      ],
    },
    {
      name: "expires",
      label: "Valid until",
      type: "date",
      required: true,
      value: l?.expires ?? dayKey(addYears(new Date(), 1)),
    },
  ];
  const read = (v: Record<string, string>) => ({
    holder: v["holder"] ?? "",
    kind: LICENCE_KINDS.find((k) => k.id === v["kind"])?.id ?? ("other" as const),
    subscriptionId: v["subscriptionId"] === "none" ? "" : (v["subscriptionId"] ?? ""),
    expires: v["expires"] ?? "",
  });
  const shown = licences.filter(
    (l) =>
      (kind === "all" || l.kind === kind) &&
      `${l.holder} ${l.key}`.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <Glass
      title="Licences"
      note="Keys and their status are recorded here. Your products don't check them yet, so suspending one does not lock anyone out by itself."
      action={
        <FormDialog
          title="New licence"
          description="A key is made for you."
          submit="Create licence"
          trigger={<Button size="sm">New licence</Button>}
          fields={fields()}
          onSubmit={(v) =>
            change(
              "finance",
              `Created a licence: ${v["holder"]}`,
              (s) => void s.licences.unshift(newLicence(read(v))),
              "good",
            )
          }
        />
      }
    >
      {licences.length === 0 ? (
        <Empty>No licences yet. Create one for each franchise, reseller or influencer.</Empty>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap gap-3">
            <Choice
              label="Account type"
              value={kind}
              onChange={setKind}
              options={[{ id: "all" as const, name: "All" }, ...LICENCE_KINDS]}
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search licences"
              placeholder="Name or key"
              className="max-w-64 min-w-40 flex-1"
            />
          </div>
          {shown.length === 0 && <Empty>No licence matches.</Empty>}
          <ul>
            {shown.map((l) => {
              const state = licenceState(l, subscriptions, today);
              const sub = subscriptions.find((s) => s.id === l.subscriptionId);
              return (
                <Row
                  key={l.id}
                  title={l.holder}
                  tag={
                    <>
                      <Pill>{kindName(l.kind)}</Pill>
                      <Pill tone={STATE[state].tone}>{STATE[state].name}</Pill>
                      <ExampleTag show={l.example} />
                    </>
                  }
                  detail={
                    <>
                      <span className="font-mono text-foreground">{l.key}</span>
                      <span className="block">
                        Valid until {day(l.expires)}.{" "}
                        {sub
                          ? `${money(sub.amount, currency)} a ${sub.cycle}, next payment ${day(sub.next)}`
                          : "No subscription linked"}
                      </span>
                      <details>
                        <summary className="cursor-pointer py-1">Key history</summary>
                        <ul>
                          {l.log.map((x, i) => (
                            <li key={`${x.at}-${i}`}>
                              {x.text}, {ago(x.at)}
                            </li>
                          ))}
                        </ul>
                      </details>
                    </>
                  }
                >
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void navigator.clipboard.writeText(l.key).then(
                        () => toast.success("Key copied"),
                        () => toast.error("The browser didn't allow copying."),
                      )
                    }
                  >
                    Copy key
                  </Button>
                  {l.suspended ? (
                    <Button
                      size="sm"
                      onClick={() =>
                        update(l, "Licence active again", (x) => void (x.suspended = false))
                      }
                    >
                      Activate
                    </Button>
                  ) : (
                    <FormDialog
                      title={`Suspend ${l.holder}?`}
                      submit="Suspend licence"
                      trigger={
                        <Button size="sm" variant="ghost">
                          Suspend
                        </Button>
                      }
                      fields={[{ name: "why", label: "Reason", required: true }]}
                      onSubmit={(v) =>
                        update(
                          l,
                          `Licence suspended (${v["why"]})`,
                          (x) => void (x.suspended = true),
                          true,
                        )
                      }
                    />
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      update(l, "Licence renewed for a year", (x) => {
                        const from = x.expires > today ? parseISO(x.expires) : new Date();
                        x.expires = dayKey(addYears(from, 1));
                      })
                    }
                  >
                    Renew
                  </Button>
                  <FormDialog
                    title={`Edit ${l.holder}`}
                    submit="Save"
                    trigger={
                      <Button size="sm" variant="ghost">
                        Edit
                      </Button>
                    }
                    fields={fields(l)}
                    onSubmit={(v) =>
                      update(l, "Licence details changed", (x) => void Object.assign(x, read(v)))
                    }
                  />
                  <SureButton
                    onSure={() =>
                      change(
                        "finance",
                        `Deleted the licence of ${l.holder}`,
                        (s) => void (s.licences = s.licences.filter((x) => x.id !== l.id)),
                        "warn",
                      )
                    }
                  >
                    Delete
                  </SureButton>
                </Row>
              );
            })}
          </ul>
        </>
      )}
    </Glass>
  );
}
